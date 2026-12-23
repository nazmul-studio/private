// New Worker entry point (wrangler.jsonc "main"). It wraps the existing Worker without changing it:
//  - every /api/ response that is a sign-in, a failed attempt or a blocked request is written to the append-only access_logs table
//  - GET /api/security/access-log returns the records, but only for a valid signed-in session
//  - /api/net/router/* is called by the OpenWrt router with its own router key (no session); /api/net/* (Network Control) needs gate() like the rest
//  - /api/monitor/router/sync is called by the router with the same key (no session); /api/monitor/* (Router Monitor) needs gate() too
//  - /api/cards/* (Card Vault) and /api/private-ai/* (Private AI, Qwen) are handled by cards.ts / qwenchat.js,
//    but only after gate() confirmed a valid session (idle/absolute expiry, lockdown, maintenance hold) and, for every non-GET request, the Origin and the CSRF token
//  - the passkey step at sign-in is OPTIONAL: password + secret code (then the emailed code) are enough, and a visitor who has a passkey can still use it.
//    Set the Worker variable PASSKEY_REQUIRED to "true" to make a registered passkey mandatory again.
import worker from "./index";
import { classify, record, list } from "./accesslog";
import { handleCards, cardsCleanup } from "./cards";
import { handleMonitor, handleMonitorRouter, monitorCleanup } from "./monitor";
import { handleNet, handleNetRouter } from "./netcontrol";
import { handleOffline, withOffline } from "./netoffline";
import { handleLimits, withSpeed } from "./netspeed";
import { handleQwenChat } from "./qwenchat.js";
import { sha256, same, rand, hmacHex } from "./crypto";
import { proofNeeded, passkeyRequired } from "./passkeypolicy.js";
export { SecurityState } from "./security";

type Env = Parameters<typeof worker.fetch>[1];
const JSON_H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const deny = (error: string, status: number) => new Response(JSON.stringify({ error }), { status, headers: JSON_H });
const isRequired = (env: Env) => passkeyRequired((env as unknown as Record<string, unknown>).PASSKEY_REQUIRED);

// index.ts asks for a single-use "proof" from the passkey step when a passkey is registered. If the passkey is optional and the visitor skipped it,
// issue that proof here. Everything else in index.ts still applies: origin, rate limit, Turnstile, password, secret code, lockdown and the emailed code.
// Cheap checks come first, and at most 10 proofs a minute are issued per visitor, so the sign-in form cannot be used to fill the database.
async function withoutPasskey(req: Request, env: Env): Promise<Request> {
  const b = (await req.clone().json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !b.turnstile || (typeof b.proof === "string" && b.proof)) return req;
  const n = ((await env.DB.prepare("SELECT COUNT(*) n FROM auth_factors WHERE kind='passkey'").first()) as { n: number } | null)?.n ?? 0;
  if (!proofNeeded({ required: false, hasPasskey: n > 0, body: b })) return req;
  const e = env as unknown as Record<string, string | undefined>;
  const ip = (await hmacHex(e.AUDIT_SALT || e.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
  const ok = ((await (await env.SECURITY.get(env.SECURITY.idFromName(`rl:proof:${ip}`)).fetch("https://do/hit?limit=10&win=60000", { method: "POST" })).json()) as { ok: boolean }).ok;
  if (!ok) return req; // too many: index.ts answers as it would without the optional step
  const proof = rand(16);
  await env.DB.prepare("INSERT INTO webauthn_challenges(id,challenge,purpose,expires_at) VALUES(?,'','proof',?)").bind(proof, Date.now() + 60e3).run();
  const headers = new Headers(req.headers);
  headers.delete("content-length");
  return new Request(req, { headers, body: JSON.stringify({ ...b, proof }) });
}

// Reuses the main Worker's own session check: /api/auth/me answers 200 only for a valid session that is not locked down.
async function gate(req: Request, env: Env, ctx: ExecutionContext): Promise<Response | { sh: string }> {
  const url = new URL(req.url), cookie = req.headers.get("Cookie") ?? "";
  const me = await worker.fetch(new Request(url.origin + "/api/auth/me", { headers: { Cookie: cookie } }), env, ctx);
  if (me.status !== 200) return me;
  const info = (await me.json().catch(() => ({}))) as { csrf?: string; held?: boolean };
  if (!info.csrf || info.held) return deny(info.held ? "maintenance" : "unauthorized", info.held ? 503 : 401);
  if (req.method !== "GET") {
    if (req.headers.get("Origin") !== url.origin) return deny("bad_origin", 403);
    if (!same(req.headers.get("X-CSRF") ?? "", info.csrf)) return deny("bad_csrf", 403);
  }
  const sid = /(?:^|; )__Host-sid=([a-f0-9]+)/.exec(cookie)?.[1];
  if (!sid) return deny("unauthorized", 401);
  return { sh: await sha256(sid) };
}

export default {
  async scheduled(e: ScheduledController, env: Env): Promise<void> {
    await worker.scheduled(e, env);
    await cardsCleanup(env).catch((x) => console.error("cards_cleanup_failed", (x as Error).message)); // best effort, never blocks the main cleanup
    await monitorCleanup(env).catch((x) => console.error("monitor_cleanup_failed", (x as Error).message));
  },
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url), p = url.pathname, m = req.method;
    if (p === "/api/security/access-log" && m === "GET") {
      const g = await gate(req, env, ctx); if (g instanceof Response) return g;
      try { return new Response(JSON.stringify(await list(env, Math.min(500, Number(url.searchParams.get("limit")) || 200), Math.max(0, Number(url.searchParams.get("offset")) || 0))), { headers: JSON_H }); }
      catch (e) { console.error("access_log_read_failed", (e as Error).message); return new Response(JSON.stringify({ error: "not_ready" }), { headers: JSON_H }); } // 200 on purpose: the app treats 503 as "maintenance"
    }
    if (p === "/api/cards" || p.startsWith("/api/cards/")) {
      const g = await gate(req, env, ctx); if (g instanceof Response) return g;
      try { return await handleCards(req, env, g); }
      catch (e) { console.error("cards_error", (e as Error).message); return deny("server_error", 500); } // never echo details
    }
    if (p.startsWith("/api/net/router/") && p !== "/api/net/router/key") {
      try { return await withSpeed(req, env, await withOffline(req, env, await handleNetRouter(req, env))); }
      catch (e) { console.error("net_router_error", (e as Error).message); return new Response("ERR server_error\n", { status: 500, headers: { "Content-Type": "text/plain" } }); }
    }
    if (p === "/api/net" || p.startsWith("/api/net/")) {
      const g = await gate(req, env, ctx); if (g instanceof Response) return g;
      try {
        if (p === "/api/net/offline" || p === "/api/net/offline/preview") return await handleOffline(req, env);
        if (p === "/api/net/limits" || p.startsWith("/api/net/limits/")) return await handleLimits(req, env);
        return await handleNet(req, env, g);
      }
      catch (e) { console.error("net_error", (e as Error).message); return deny("server_error", 500); }
    }
    if (p === "/api/monitor/router/sync") {
      try { return await handleMonitorRouter(req, env); }
      catch (e) { console.error("monitor_router_error", (e as Error).message); return deny("server_error", 500); }
    }
    if (p.startsWith("/api/monitor/")) {
      const g = await gate(req, env, ctx); if (g instanceof Response) return g;
      try { return await handleMonitor(req, env, g); }
      catch (e) { console.error("monitor_error", (e as Error).message); return deny("server_error", 500); }
    }
    if (p === "/api/private-ai" || p.startsWith("/api/private-ai/")) {
      const g = await gate(req, env, ctx); if (g instanceof Response) return g;
      try { return await handleQwenChat(req, env, g, ctx); }
      catch { console.error("private_ai_error"); return deny("server_error", 500); } // never log or echo details: they could contain message text
    }
    let fwd = req;
    if (p === "/api/security/config") { // the sign-in page learns here whether the passkey step is mandatory
      const c = await worker.fetch(req, env, ctx), d = await c.clone().json().catch(() => null);
      if (!d || typeof d !== "object") return c;
      const h = new Headers(c.headers); h.delete("content-length");
      return new Response(JSON.stringify({ ...(d as object), passkeyRequired: isRequired(env) }), { status: c.status, headers: h });
    }
    if (p === "/api/auth/login" && m === "POST" && !isRequired(env) && req.headers.get("Origin") === url.origin) fwd = await withoutPasskey(req, env);
    const res = await worker.fetch(fwd, env, ctx);
    if (p.startsWith("/api/")) {
      const copy = res.status >= 400 && (res.headers.get("Content-Type") ?? "").includes("json") ? res.clone() : null; // cloned now, read later, so the visitor's response is never delayed
      ctx.waitUntil((async () => {
        try {
          const code = copy ? (((await copy.json().catch(() => ({}))) as { error?: string }).error ?? "") : "", ev = classify(m, p, res.status, code);
          if (ev) await record(env, req, ev, res.status, p);
        } catch (e) { console.error("access_log_failed", (e as Error).message); } // logging must never break the vault
      })());
    }
    return res;
  },
};
