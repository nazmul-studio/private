// NextDNS Control Center API. Mounted from entry.ts after the main Worker validated the session and entry.ts checked Origin/CSRF.
// Two independent accounts (router_01 / router_02): separate API key, separate configuration id, separate requests, never merged server-side
// except the optional read-only /overview, which still returns each router's data and errors separately.
// API keys live only in Worker secrets (NEXTDNS_API_KEY_R1 / _R2) and are never sent to the browser or logged.
// This is a fixed allowlist of operations that exist in the official docs (https://nextdns.github.io/api/); it is not a generic proxy.
import { hmacHex } from "./crypto";
import { SLOTS, validDomain, validId, validRewriteId, validIp, ANALYTICS, SECURITY_KEYS, pickQuery, bools } from "./dnspolicy.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
type Up = { status: number; data?: any; meta?: any; errors?: { code: string; detail: string; source?: unknown }[]; err?: string };
const BASE = "https://api.nextdns.io";
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const RETENTION_MAX = 63072000; // 2 years in seconds; NextDNS validates the allowed values itself

const creds = (env: Env, slot: string) => {
  const k = env[`NEXTDNS_API_KEY_${slot}`], pid = env[`NEXTDNS_PROFILE_${slot}`];
  return typeof k === "string" && k.length > 8 && typeof pid === "string" && /^[a-z0-9]{4,16}$/i.test(pid) ? { k, pid } : null;
};

async function up(env: Env, slot: string, method: string, path: string, qs?: URLSearchParams, body?: unknown): Promise<Up> {
  const c = creds(env, slot);
  if (!c) return { status: 409, err: "not_configured" };
  const q = qs && qs.toString() ? `?${qs}` : "";
  let r: Response;
  try {
    r = await fetch(`${BASE}/profiles/${c.pid}${path}${q}`, { method, headers: { "X-Api-Key": c.k, Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  } catch { return { status: 504, err: "upstream_unreachable" }; }
  if (r.status === 401 || r.status === 403) return { status: 502, err: "upstream_auth" }; // our key was rejected; never forwarded as 401 (the app treats 401 as "signed out")
  if (r.status === 204) return { status: 204 };
  const j = (await r.json().catch(() => null)) as { data?: unknown; meta?: unknown; errors?: { code?: unknown; detail?: unknown; source?: unknown }[] } | null;
  if (!j) return { status: 502, err: "upstream_bad_response" };
  // The API answers HTTP 200 with {errors:[...]} for user errors (invalid domain, duplicate name, ...). Normalise to a real error status.
  if (Array.isArray(j.errors)) return { status: r.status === 400 ? 400 : 422, errors: j.errors.slice(0, 5).map((e) => ({ code: String(e.code ?? "").slice(0, 60), detail: String(e.detail ?? "").slice(0, 200), source: e.source })) };
  if (!r.ok) return { status: r.status >= 500 ? 502 : r.status === 429 ? 429 : 400, err: "upstream_" + r.status };
  return { status: 200, data: j.data, meta: j.meta };
}
const out = (u: Up, extra: Record<string, unknown> = {}) => (u.err || u.errors ? json({ error: u.err ?? "rejected", errors: u.errors }, u.status) : json({ ok: true, data: u.data, meta: u.meta, ...extra }));

export async function handleDns(req: Request, env: Env, a: { sh: string }): Promise<Response> {
  const url = new URL(req.url), p = url.pathname, m = req.method;
  const ipH = (await hmacHex(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
  const hit = async (name: string, limit: number, win: number) => ((await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()) as { ok: boolean }).ok;
  if (Number(req.headers.get("content-length") ?? 0) > 16384) return json({ error: "too_large" }, 413);
  if (!(await hit(`rl:dns:${ipH}`, 300, 600e3))) return json({ error: "rate_limited" }, 429);
  const body = async () => ((m === "GET" ? {} : await req.json().catch(() => ({}))) ?? {}) as Record<string, any>;
  const bad = (field: string) => json({ error: "invalid", message: `Invalid ${field}.` }, 400);

  if (p === "/api/dns/status" && m === "GET") return json({ router_01: { configured: !!creds(env, "R1") }, router_02: { configured: !!creds(env, "R2") } });

  // Optional read-only combined overview: two independent sets of calls, errors kept per router.
  if (p === "/api/dns/overview" && m === "GET") {
    const f = pickQuery("analytics", new URLSearchParams({ from: url.searchParams.get("from") ?? "-24h" }));
    if (f.bad) return bad(f.bad);
    const one = async (slot: string) => {
      if (!creds(env, slot)) return { configured: false };
      const [st, enc, dev] = await Promise.all([up(env, slot, "GET", "/analytics/status", f.qs), up(env, slot, "GET", "/analytics/encryption", f.qs), up(env, slot, "GET", "/analytics/devices", new URLSearchParams([...f.qs, ["limit", "100"]]))]);
      return { configured: true, status: st.data ?? null, encryption: enc.data ?? null, devices: dev.data ?? null, error: [st, enc, dev].find((x) => x.err || x.errors)?.err ?? null };
    };
    const [r1, r2] = await Promise.all([one("R1"), one("R2")]);
    return json({ router_01: r1, router_02: r2 });
  }

  const sm = /^\/api\/dns\/(router_0[12])(\/[A-Za-z0-9/_;.-]*)?$/.exec(p);
  if (!sm) return json({ error: "not_found" }, 404);
  const slotName = sm[1], slot = (SLOTS as Record<string, string>)[slotName], rest = sm[2] ?? "";
  const audit = (action: string, ok: boolean) => env.DB.prepare("INSERT INTO dns_audit(at,slot,action,ok,ip_hash) VALUES(?,?,?,?,?)").bind(Date.now(), slotName, action, ok ? 1 : 0, ipH).run().catch(() => {});
  const write = async (action: string, method: string, path: string, payload?: unknown) => {
    if (!(await hit(`rl:dnsw:${ipH}`, 60, 600e3))) return json({ error: "rate_limited" }, 429);
    const u = await up(env, slot, method, path, undefined, payload);
    await audit(action, !u.err && !u.errors);
    return u.status === 204 ? json({ ok: true }) : out(u);
  };

  // ----- reads -----
  if (m === "GET") {
    if (rest === "/profile") { const u = await up(env, slot, "GET", ""); return out(u, { configId: creds(env, slot)?.pid }); }
    const an = /^\/analytics\/([A-Za-z]+)$/.exec(rest);
    if (an) {
      if (!ANALYTICS.has(an[1])) return bad("analytics endpoint");
      const q = pickQuery("analytics", url.searchParams); if (q.bad) return bad(q.bad);
      return out(await up(env, slot, "GET", `/analytics/${an[1]}${url.searchParams.get("series") === "1" ? ";series" : ""}`, q.qs));
    }
    if (rest === "/logs") { const q = pickQuery("logs", url.searchParams); if (q.bad) return bad(q.bad); return out(await up(env, slot, "GET", "/logs", q.qs)); }
    if (rest === "/logs/download") { const u = await up(env, slot, "GET", "/logs/download", new URLSearchParams({ redirect: "0" })); return out(u); }
    if (rest === "/logs/stream") {
      const c = creds(env, slot); if (!c) return json({ error: "not_configured" }, 409);
      const q = pickQuery("stream", url.searchParams); if (q.bad) return bad(q.bad);
      let r: Response;
      try { r = await fetch(`${BASE}/profiles/${c.pid}/logs/stream${q.qs.toString() ? `?${q.qs}` : ""}`, { headers: { "X-Api-Key": c.k, Accept: "text/event-stream" }, signal: req.signal }); } catch { return json({ error: "upstream_unreachable" }, 504); }
      if (!r.ok || !r.body) return json({ error: r.status === 401 || r.status === 403 ? "upstream_auth" : "upstream_" + r.status }, 502);
      return new Response(r.body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Accel-Buffering": "no" } });
    }
    if (rest === "/rewrites") return out(await up(env, slot, "GET", "/rewrites"));
    return json({ error: "not_found" }, 404);
  }

  // ----- writes (Origin + CSRF already enforced by entry.ts) -----
  const b = await body();
  if (m === "PATCH") {
    if (rest === "/security") { const v = bools(b, SECURITY_KEYS); return v ? write("security.update", "PATCH", "/security", v) : bad("security setting"); }
    if (rest === "/privacy") { const v = bools(b, ["disguisedTrackers", "allowAffiliate"]); return v ? write("privacy.update", "PATCH", "/privacy", v) : bad("privacy setting"); }
    if (rest === "/parental") { const v = bools(b, ["safeSearch", "youtubeRestrictedMode", "blockBypass"]); return v ? write("parental.update", "PATCH", "/parentalControl", v) : bad("parental setting"); }
    if (rest === "/settings") { const v = bools(b, ["csam", "web3"]); return v ? write("settings.update", "PATCH", "/settings", v) : bad("setting"); }
    if (rest === "/settings/performance") { const v = bools(b, ["ecs", "cacheBoost", "cnameFlattening"]); return v ? write("performance.update", "PATCH", "/settings/performance", v) : bad("performance setting"); }
    if (rest === "/settings/blockPage") { const v = bools(b, ["enabled"]); return v ? write("blockpage.update", "PATCH", "/settings/blockPage", v) : bad("block page setting"); }
    if (rest === "/settings/logs") {
      const v: Record<string, unknown> = {};
      if (b.enabled !== undefined) { if (typeof b.enabled !== "boolean") return bad("enabled"); v.enabled = b.enabled; }
      if (b.drop !== undefined) { const d = bools(b.drop, ["ip", "domain"]); if (!d) return bad("drop"); v.drop = d; }
      if (b.retention !== undefined) { if (!Number.isInteger(b.retention) || b.retention < 1 || b.retention > RETENTION_MAX) return bad("retention"); v.retention = b.retention; }
      if (b.location !== undefined) { if (typeof b.location !== "string" || !/^[a-z]{2,4}$/.test(b.location)) return bad("location"); v.location = b.location; }
      return Object.keys(v).length ? write("logs.update", "PATCH", "/settings/logs", v) : bad("logging setting");
    }
    const ch = /^\/(parental)\/(services|categories)\/([a-z0-9._-]+)$/.exec(rest);
    if (ch) { if (!validId(ch[3])) return bad("id"); if (typeof b.active !== "boolean") return bad("active"); return write(`parental.${ch[2]}.toggle`, "PATCH", `/parentalControl/${ch[2]}/${ch[3]}`, { active: b.active }); }
    const dl = /^\/(denylist|allowlist)\/([a-z0-9.-]+)$/.exec(rest);
    if (dl) { if (!validDomain(dl[2])) return bad("domain"); if (typeof b.active !== "boolean") return bad("active"); return write(`${dl[1]}.toggle`, "PATCH", `/${dl[1]}/${dl[2]}`, { active: b.active }); }
  }
  if (m === "POST") {
    if (rest === "/privacy/blocklists") return validId(b.id) ? write("blocklist.add", "POST", "/privacy/blocklists", { id: b.id }) : bad("blocklist id");
    const pc = /^\/parental\/(services|categories)$/.exec(rest);
    if (pc) { if (!validId(b.id)) return bad("id"); return write(`parental.${pc[1]}.add`, "POST", `/parentalControl/${pc[1]}`, { id: b.id, active: b.active !== false }); }
    const dl = /^\/(denylist|allowlist)$/.exec(rest);
    if (dl) { if (!validDomain(b.id)) return bad("domain"); return write(`${dl[1]}.add`, "POST", `/${dl[1]}`, { id: b.id, active: b.active !== false }); }
    if (rest === "/rewrites") {
      // The rewrite body format (name + content) is not spelled out on the official docs page, so errors from NextDNS are returned verbatim.
      if (!validDomain(b.name) || !validIp(b.content)) return bad("rewrite (domain and IPv4/IPv6 address required)");
      return write("rewrite.add", "POST", "/rewrites", { name: b.name, content: b.content });
    }
  }
  if (m === "DELETE") {
    if (rest === "/logs") { if (b.confirm !== true) return json({ error: "confirm", message: "Confirm clearing the logs." }, 400); return write("logs.clear", "DELETE", "/logs"); }
    const bl = /^\/privacy\/blocklists\/([a-z0-9._-]+)$/.exec(rest);
    if (bl) return validId(bl[1]) ? write("blocklist.remove", "DELETE", `/privacy/blocklists/${bl[1]}`) : bad("id");
    const pc = /^\/parental\/(services|categories)\/([a-z0-9._-]+)$/.exec(rest);
    if (pc) return validId(pc[2]) ? write(`parental.${pc[1]}.remove`, "DELETE", `/parentalControl/${pc[1]}/${pc[2]}`) : bad("id");
    const dl = /^\/(denylist|allowlist)\/([a-z0-9.-]+)$/.exec(rest);
    if (dl) return validDomain(dl[2]) ? write(`${dl[1]}.remove`, "DELETE", `/${dl[1]}/${dl[2]}`) : bad("domain");
    const rw = /^\/rewrites\/([A-Za-z0-9_-]+)$/.exec(rest);
    if (rw) return validRewriteId(rw[1]) ? write("rewrite.remove", "DELETE", `/rewrites/${rw[1]}`) : bad("id");
  }
  return json({ error: "not_found" }, 404);
}
