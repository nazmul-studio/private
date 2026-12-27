// Router Monitor: traffic log, block rules, VPN protection and device names.
// handleMonitor()       /api/monitor/*             owner panel, mounted from entry.ts after gate() (session + Origin + CSRF).
// handleMonitorRouter() /api/monitor/router/sync   called by the OpenWrt router with its Network Control key (no browser session).
// The router sits behind CGNAT, so the Worker never connects to it: every few seconds the router posts what it saw and gets the policy back.
// Router credentials never reach the browser. Logs come from TLS server names, HTTP Host headers and QUIC packets, never from DNS.
// The free D1 plan allows 100,000 written rows a day, so a report is stored as ONE row and the totals of a day are ONE row that is updated.
import { appById } from "../public/assets/monitor/apps.js";
import type { AuditEntry, Device, LogEntry, LogFilter, MonitorStatus, ProtectionSettings, Rule, User, VpnAttempt } from "../public/assets/monitor/contracts.js";
import { buildUsers, isRandomMac, matchesFilter, protectionDetail, ruleDetail, ruleName, sameRule, validMac, validProtection, validRule, withDefaults } from "../public/assets/monitor/rules.js";
import { hmacHex, same, sha256 } from "./crypto";
import { addToDay, buildPolicy, dayOf, dayStart, emptyDay, envInt, MAX_BODY, ONLINE_MS, overview, parseCursor, parseReport, toEntry } from "./monitorpolicy.js";
import { blockedMacs, devRows, ensureExtend, ensureSchema as ensureNet } from "./netcontrol";
import { cleanText } from "./netpolicy.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
type RuleRow = { id: number; type: string; target: string; scope_kind: string; scope_id: string | null; time_from: string | null; time_to: string | null; enabled: number; created_at: number; updated_at: number };
type Day = { day: number; entries: number; data: string; batch: string; updated_at: number };
type LogRow = { id: number; data: string };
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const hit = async (env: Env, name: string, limit: number, win: number) => ((await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()) as { ok: boolean }).ok;
const all = async <T>(q: { all(): Promise<{ results: unknown[] }> }) => (await q.all()).results as T[];
const MAX_RULES = 500, SCAN = 4000, ROWS = 60, STREAM_MS = 110e3, STREAM_STEP = 5e3;
const retention = (env: Env) => envInt(env.MONITOR_RETENTION_DAYS, 30, 1, 365);
const dailyLimit = (env: Env) => envInt(env.MONITOR_DAILY_LIMIT, 40000, 1000, 500000);

// Same statements as migrations/0017_router_monitor.sql, applied on first use so the section works even if the migration was not run by hand.
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS monitor_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, data TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS monitor_days (day INTEGER PRIMARY KEY, first_id INTEGER, entries INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, batch TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS monitor_rules (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, target TEXT NOT NULL, scope_kind TEXT NOT NULL, scope_id TEXT, time_from TEXT, time_to TEXT, enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS monitor_names (mac TEXT PRIMARY KEY, name TEXT NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS monitor_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '')",
  "CREATE TRIGGER IF NOT EXISTS monitor_audit_no_update BEFORE UPDATE ON monitor_audit BEGIN SELECT RAISE(ABORT, 'monitor_audit is append-only'); END",
  "CREATE TRIGGER IF NOT EXISTS monitor_audit_no_delete BEFORE DELETE ON monitor_audit BEGIN SELECT RAISE(ABORT, 'monitor_audit is append-only'); END",
  "CREATE TABLE IF NOT EXISTS monitor_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
];
let schemaOk = false;
async function ensureSchema(env: Env) {
  if (schemaOk) return;
  await ensureNet(env); await ensureExtend(env); // names, devices and the router key come from Network Control
  try { await env.DB.prepare("SELECT 1 FROM monitor_kv LIMIT 1").first(); } catch { await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q))); }
  schemaOk = true;
}

const toRule = (r: RuleRow): Rule => ({ id: String(r.id), type: r.type as Rule["type"], target: r.target, scope: { kind: r.scope_kind as Rule["scope"]["kind"], id: r.scope_id }, schedule: r.time_from && r.time_to ? { from: r.time_from, to: r.time_to } : null, enabled: !!r.enabled, createdAt: r.created_at, updatedAt: r.updated_at });
const rules = async (env: Env) => (await all<RuleRow>(env.DB.prepare("SELECT * FROM monitor_rules ORDER BY id"))).map(toRule);
const protection = async (env: Env): Promise<ProtectionSettings> => { const r = (await env.DB.prepare("SELECT v FROM monitor_kv WHERE k='protection'").first()) as { v: string } | null; return withDefaults(r ? JSON.parse(r.v) : null); };
const dayRow = async (env: Env, day: number) => (await env.DB.prepare("SELECT day, entries, data, batch, updated_at FROM monitor_days WHERE day=?").bind(day).first()) as Day | null;
const dayData = (r: Day | null): ReturnType<typeof emptyDay> => (r ? JSON.parse(r.data) : emptyDay());

// UserDirectory: Network Control customers (read only) plus the names typed in this section.
async function directory(env: Env) {
  const [c, d, n] = await env.DB.batch([env.DB.prepare("SELECT id, name FROM net_customers ORDER BY name"), env.DB.prepare("SELECT mac, customer_id FROM net_devices"), env.DB.prepare("SELECT mac, name FROM monitor_names")]);
  return buildUsers({ customers: c.results, devices: d.results, names: n.results }) as { users: User[]; byMac: Map<string, { id: string; name: string; own: boolean }> };
}

// ---------- traffic log ----------
type Names = (mac: string) => string | null;
/** Newest first. A search looks at SCAN stored reports at most and then returns a cursor, so a rare word cannot read the whole table in one request. */
async function readLogs(env: Env, f: LogFilter, before: string | null, limit: number, users: User[], nameOf: Names): Promise<{ entries: LogEntry[]; next: string | null }> {
  const none = { entries: [], next: null }, cur = parseCursor(before), macs = f.user ? users.find((u) => u.id === f.user)?.macs ?? [] : null;
  if (macs && !macs.length) return none;
  const b = (await env.DB.prepare("SELECT (SELECT MIN(id) FROM monitor_logs) lo, (SELECT MAX(id) FROM monitor_logs) hi, (SELECT first_id FROM monitor_days WHERE day>=? AND first_id IS NOT NULL ORDER BY day LIMIT 1) a, (SELECT first_id FROM monitor_days WHERE day>? AND first_id IS NOT NULL ORDER BY day LIMIT 1) z")
    .bind(dayOf(f.from ?? 0), dayOf(f.to ?? 0)).first()) as { lo: number | null; hi: number | null; a: number | null; z: number | null };
  if (b.lo === null || b.hi === null || (f.from && b.a === null)) return none;
  const lo = f.from ? Math.max(b.lo, b.a!) : b.lo, hi = Math.min(cur?.row ?? b.hi, f.to && b.z !== null ? b.z - 1 : b.hi), floor = Math.max(lo, hi - SCAN + 1);
  if (hi < lo) return none;
  // Cheap text test in SQL first, exact test on the parsed entries after it.
  const words: string[][] = [];
  if (f.mac) words.push([f.mac]);
  if (macs && macs.length <= 20) words.push(macs);
  if (f.q) words.push([f.q.toLowerCase()]);
  if (f.app) words.push([`"${f.app}"`, ...(appById(f.app)?.domains ?? [])]);
  const where = words.map((w) => ` AND (${w.map(() => "instr(data, ?)>0").join(" OR ")})`).join("");
  const rows = await all<LogRow>(env.DB.prepare(`SELECT id, data FROM monitor_logs WHERE id BETWEEN ? AND ? AND last_at>=? AND first_at<=?${where} ORDER BY id DESC LIMIT ${ROWS}`).bind(floor, hi, f.from ?? 0, f.to ?? Number.MAX_SAFE_INTEGER, ...words.flat()));
  const entries: LogEntry[] = [];
  for (const r of rows) {
    const list = JSON.parse(r.data) as unknown[];
    for (let i = (cur && cur.row === r.id ? Math.min(cur.index, list.length) : list.length) - 1; i >= 0; i--) {
      const e = toEntry(r.id, i, list[i], nameOf) as LogEntry;
      if (!matchesFilter(e, f, macs)) continue;
      entries.push(e); if (entries.length === limit) return { entries, next: i > 0 || r.id > lo ? e.id : null };
    }
  }
  return { entries, next: rows.length === ROWS ? `${rows[ROWS - 1].id}-0` : floor > lo ? `${floor}-0` : null };
}
async function newer(env: Env, after: number | null, nameOf: Names) {
  if (after === null) return { last: ((await env.DB.prepare("SELECT MAX(id) n FROM monitor_logs").first()) as { n: number | null }).n ?? 0, entries: [] };
  const rows = await all<LogRow>(env.DB.prepare("SELECT id, data FROM monitor_logs WHERE id>? ORDER BY id LIMIT 20").bind(after));
  return { last: rows.at(-1)?.id ?? after, entries: rows.flatMap((r) => (JSON.parse(r.data) as unknown[]).map((x, i) => toEntry(r.id, i, x, nameOf) as LogEntry)) };
}
// Server-Sent Events. The stream looks for new reports every 5 seconds and ends after two minutes; the browser then reconnects with the last id it has.
function stream(env: Env, after: number | null, nameOf: Names): Response {
  let open = true; const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(c) {
      try {
        const end = Date.now() + STREAM_MS; let last = after, first = true;
        c.enqueue(enc.encode("retry: 1500\n\n"));
        while (open && Date.now() < end) {
          const r = await newer(env, last, nameOf); last = r.last; if (!open) return;
          c.enqueue(enc.encode(first || r.entries.length ? `id: ${last}\ndata: ${JSON.stringify(r.entries)}\n\n` : ": wait\n\n")); first = false;
          await new Promise((x) => setTimeout(x, STREAM_STEP));
        }
        if (open) c.close();
      } catch (e) { console.error("monitor_stream_error", (e as Error).message); if (open) c.close(); }
    },
    cancel() { open = false; },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

// ---------- owner panel ----------
export async function handleMonitor(req: Request, env: Env, a: { sh: string }): Promise<Response> {
  const url = new URL(req.url), p = url.pathname.slice("/api/monitor".length), m = req.method, q = url.searchParams, now = Date.now(), today = dayOf(now), sid = a.sh.slice(0, 16);
  if (p === "/status" && m === "GET" && env.ROUTER_MONITOR_PROVIDER !== "http") return json({ provider: "mock", retentionDays: retention(env), agentLast: null } satisfies MonitorStatus);
  if (!(await hit(env, `rl:mon:${m === "GET" ? "r" : "w"}:${sid}`, m === "GET" ? 240 : 90, 60e3))) return json({ error: "rate_limited" }, 429);
  await ensureSchema(env);
  const body = async () => ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  // The vault has one owner, so "who" is the session: where it signed in from and the start of its id (see Sessions).
  const audit = async (action: string, target: string, detail = "") => {
    const s = (await env.DB.prepare("SELECT city, country FROM active_sessions WHERE id_hash=?").bind(a.sh).first()) as { city: string | null; country: string | null } | null;
    const actor = `Owner · ${[s?.city, s?.country].filter(Boolean).join(", ") || "unknown place"} · session ${a.sh.slice(0, 6)}`;
    return env.DB.prepare("INSERT INTO monitor_audit(at,actor,action,target,detail) VALUES(?,?,?,?,?)").bind(now, actor, action, target.slice(0, 260), detail.slice(0, 300));
  };

  if (m === "GET") {
    if (p === "/status") {
      const r = (await env.DB.prepare("SELECT day, entries, updated_at FROM monitor_days ORDER BY day DESC LIMIT 1").first()) as Day | null;
      return json({ provider: "http", retentionDays: retention(env), agentLast: r?.updated_at ?? null, dayFull: r?.day === today && r.entries >= dailyLimit(env) } satisfies MonitorStatus);
    }
    if (p === "/logs" || p === "/logs/stream" || p === "/logs/tail") {
      const dir = await directory(env), nameOf: Names = (mac) => dir.byMac.get(mac)?.name ?? null;
      const id = (s: string | null) => (s && /^\d{1,15}$/.test(s) ? Number(s) : null);
      if (p === "/logs/stream") return stream(env, id(req.headers.get("Last-Event-ID")), nameOf);
      if (p === "/logs/tail") return json(await newer(env, id(q.get("after")), nameOf));
      const g = (k: string, max: number) => q.get(k)?.slice(0, max) || undefined, action = q.get("action"), t = (k: string) => { const n = Number(q.get(k)); return q.get(k) && Number.isFinite(n) && n > 0 ? n : undefined; };
      const f: LogFilter = { user: g("user", 64), mac: g("mac", 17), q: g("q", 80), app: g("app", 20), action: action === "allowed" || action === "blocked" ? action : undefined, from: t("from"), to: t("to") };
      return json(await readLogs(env, f, q.get("before"), envInt(q.get("limit") ?? undefined, 100, 1, 500), dir.users, nameOf));
    }
    if (p === "/users") return json({ users: (await directory(env)).users });
    if (p === "/devices") return json({ devices: await devices(env, now) });
    if (p === "/rules") return json({ rules: await rules(env) });
    if (p === "/protection") return json({ settings: await protection(env) });
    if (p === "/audit") return json({ audit: (await all<AuditEntry>(env.DB.prepare("SELECT id, at, actor, action, target, detail FROM monitor_audit ORDER BY id DESC LIMIT 100"))).map((r) => ({ ...r, id: String(r.id) })) });
    if (p === "/vpn-attempts") {
      const dir = await directory(env), out: VpnAttempt[] = [];
      for (const r of await all<Day>(env.DB.prepare("SELECT day, data FROM monitor_days WHERE day>? ORDER BY day DESC").bind(today - 7)))
        for (const [k, [count, firstAt, lastAt]] of Object.entries((JSON.parse(r.data) as { vpn: Record<string, [number, number, number]> }).vpn)) { const [mac, kind] = k.split("|"); out.push({ id: `${r.day}|${k}`, kind, mac, userName: dir.byMac.get(mac)?.name ?? null, count, firstAt, lastAt }); }
      return json({ attempts: out.sort((x, y) => y.lastAt - x.lastAt).slice(0, 200) });
    }
    if (p === "/overview") {
      const n = ((await env.DB.prepare("SELECT COUNT(*) n FROM net_seen WHERE last_seen>?").bind(now - 30 * 86400e3).first()) as { n: number }).n, d = dayData(await dayRow(env, today));
      return json(overview(d, dayData(await dayRow(env, today - 1)), Math.max(n, Object.keys(d.use).length), now));
    }
    return json({ error: "not_found" }, 404);
  }

  if (p === "/protection" && m === "PUT") {
    const r = validProtection(await body()); if (!r.v) return json({ error: "invalid", field: r.bad }, 400);
    const next = { ...(await protection(env)), ...r.v };
    await env.DB.batch([env.DB.prepare("INSERT INTO monitor_kv(k,v) VALUES('protection',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(next)), await audit("protection", protectionDetail(r.v))]);
    return json({ settings: next });
  }
  const dm = /^\/devices\/([^/]{1,60})$/.exec(p);
  if (dm && m === "PUT") {
    let mac = ""; try { mac = decodeURIComponent(dm[1]).toLowerCase(); } catch { /* not a MAC */ }
    const name = (await body()).name;
    if (!validMac(mac)) return json({ error: "invalid", field: "mac" }, 400);
    if (typeof name !== "string" || name.trim().length > 60) return json({ error: "invalid", field: "name" }, 400);
    const v = cleanText(name, 60);
    await env.DB.batch([v ? env.DB.prepare("INSERT INTO monitor_names(mac,name,updated_at) VALUES(?,?,?) ON CONFLICT(mac) DO UPDATE SET name=excluded.name, updated_at=excluded.updated_at").bind(mac, v, now) : env.DB.prepare("DELETE FROM monitor_names WHERE mac=?").bind(mac), await audit("name", mac, v || "Network Control name")]);
    return json({ ok: true });
  }
  const rm = /^\/rules(?:\/(\d{1,9}))?$/.exec(p);
  if (rm && ((m === "POST" && !rm[1]) || ((m === "PATCH" || m === "DELETE") && rm[1]))) {
    const list = await rules(env), old = rm[1] ? list.find((r) => r.id === rm[1]) : undefined, users = (await directory(env)).users;
    if (rm[1] && !old) return json({ error: "not_found" }, 404);
    if (m === "DELETE") { await env.DB.batch([env.DB.prepare("DELETE FROM monitor_rules WHERE id=?").bind(Number(old!.id)), await audit("rule_delete", ruleName(old!), ruleDetail(old!, users))]); return json({ ok: true }); }
    const r = validRule({ ...old, ...(await body()) }); if (!r.v) return json({ error: "invalid", field: r.bad }, 400);
    if (list.some((x) => x.id !== old?.id && sameRule(x, r.v))) return json({ error: "duplicate" }, 409);
    if (!old && list.length >= MAX_RULES) return json({ error: "limit" }, 409);
    const v = r.v, cols = [v.type, v.target, v.scope.kind, v.scope.id, v.schedule?.from ?? null, v.schedule?.to ?? null, v.enabled ? 1 : 0];
    const [row] = await env.DB.batch([old ? env.DB.prepare("UPDATE monitor_rules SET type=?, target=?, scope_kind=?, scope_id=?, time_from=?, time_to=?, enabled=?, updated_at=? WHERE id=? RETURNING *").bind(...cols, now, Number(old.id)) : env.DB.prepare("INSERT INTO monitor_rules(type,target,scope_kind,scope_id,time_from,time_to,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?) RETURNING *").bind(...cols, now, now), await audit(old ? "rule_edit" : "rule_add", ruleName(v), ruleDetail(v, users))]);
    return json({ rule: toRule(row.results[0] as RuleRow) }, old ? 200 : 201);
  }
  return json({ error: "not_found" }, 404);
}

async function devices(env: Env, now: number): Promise<Device[]> {
  const today = dayOf(now), dir = await directory(env), used = dayData(await dayRow(env, today)).use as Record<string, [number, number, string, string, number]>;
  const seen = await all<{ mac: string; ip: string; host: string; last_seen: number }>(env.DB.prepare("SELECT mac, ip, host, last_seen FROM net_seen WHERE last_seen>? ORDER BY last_seen DESC LIMIT 300").bind(now - 30 * 86400e3));
  const due = ((await env.DB.prepare("SELECT due_day FROM net_settings WHERE id=1").first()) as { due_day: number } | null)?.due_day ?? 10, off = new Set(blockedMacs(await devRows(env), now, due)), bySeen = new Map(seen.map((s) => [s.mac, s]));
  return [...new Set([...Object.keys(used), ...bySeen.keys(), ...dir.byMac.keys()])].map((mac) => {
    const u = used[mac], s = bySeen.get(mac), who = dir.byMac.get(mac);
    // A DHCP lease lasts for hours after a phone has left, so "online" means traffic in the last minutes.
    return { mac, userName: who?.name ?? null, userId: who?.id ?? null, nameSource: who ? (who.own ? "monitor" : "customer") : null, ip: u?.[2] || s?.ip || "", hostname: u?.[3] || s?.host || "", online: !!u && now - u[4] < ONLINE_MS, lastSeen: u?.[4] ?? s?.last_seen ?? null, bytesDown: u?.[0] ?? 0, bytesUp: u?.[1] ?? 0, randomMac: isRandomMac(mac), billingBlocked: off.has(mac) };
  });
}

// ---------- router side ----------
export async function handleMonitorRouter(req: Request, env: Env): Promise<Response> {
  const now = Date.now(), ip = (await hmacHex(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
  if (req.method !== "POST") return json({ error: "not_found" }, 404);
  if (!(await hit(env, `rl:monr:${ip}`, 40, 60e3))) return json({ error: "rate_limited" }, 429);
  const text = Number(req.headers.get("content-length") ?? 0) > MAX_BODY ? "" : await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return json({ error: "too_large" }, 413);
  await ensureSchema(env);
  // The key travels in the body, not in the address, so it does not end up in request logs. It is the key the router already has from Network Control.
  let b: Record<string, unknown> | null = null; try { b = JSON.parse(text); } catch { /* handled below */ }
  const key = String(b?.key ?? ""), t = /^[a-f0-9]{48}$/.test(key) ? ((await env.DB.prepare("SELECT token_hash FROM net_router WHERE id=1").first()) as { token_hash: string } | null) : null;
  if (!t || !same(await sha256(key), t.token_hash)) return json({ error: "bad_key" }, 403);
  const rep = parseReport(b, now); if (!rep) return json({ error: "invalid" }, 400);
  if (!(await protection(env)).logging) rep.log = []; // logging off: nothing is stored

  const day = dayOf(now), old = await dayRow(env, day), news = rep.log.length + rep.usage.length + rep.vpn.length > 0;
  const repeat = !!rep.batch && old?.batch === rep.batch; // the answer got lost and the router sent the same report again
  if (!repeat && (news || now - (old?.updated_at ?? 0) > 60e3)) {
    const store = rep.log.length > 0 && (old?.entries ?? 0) < dailyLimit(env), d = addToDay(dayData(old), rep, now);
    await env.DB.batch([
      ...(store ? [env.DB.prepare("INSERT INTO monitor_logs(first_at,last_at,data) VALUES(?,?,?)").bind(rep.log[0][0], rep.log.at(-1)![0], JSON.stringify(rep.log))] : []),
      env.DB.prepare(`INSERT INTO monitor_days(day,first_id,entries,data,batch,updated_at) VALUES(?,${store ? "(SELECT MAX(id) FROM monitor_logs)" : "NULL"},?,?,?,?) ON CONFLICT(day) DO UPDATE SET first_id=COALESCE(monitor_days.first_id, excluded.first_id), entries=excluded.entries, data=excluded.data, batch=excluded.batch, updated_at=excluded.updated_at`)
        .bind(day, (old?.entries ?? 0) + (store ? rep.log.length : 0), JSON.stringify(d), rep.batch, now),
    ]);
  }
  const list = await rules(env), users = list.some((r) => r.enabled && r.scope.kind === "user") ? (await directory(env)).users : [];
  const policy = buildPolicy(list, await protection(env), users), id = (await sha256(JSON.stringify(policy))).slice(0, 16);
  return json({ ok: true, policy: id === rep.policy ? null : { id, ...policy } });
}

/** Hourly cleanup (entry.ts scheduled). Removes log rows and day totals older than MONITOR_RETENTION_DAYS. */
export async function monitorCleanup(env: Env): Promise<void> {
  const day = dayOf(Date.now()) - retention(env);
  const has = await env.DB.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='monitor_logs'").first(); if (!has) return;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM monitor_logs WHERE id IN (SELECT id FROM monitor_logs ORDER BY id LIMIT 3000) AND last_at<?").bind(dayStart(day)),
    env.DB.prepare("DELETE FROM monitor_days WHERE day<?").bind(day),
  ]);
}
