// Download / upload per device, kept per day (Bangladesh time) for the current month only.
// The router sends running byte totals per IP; the difference from the last report is added to today.
import { sha256, same, hmacHex } from "./crypto";
import { parseLeases } from "./netpolicy.js";
import { ensureSchema } from "./netcontrol";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
type Count = { down: number; up: number };
const text = (d: string, status = 200) => new Response(d, { status, headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
const dhakaDay = (now: number) => new Date(now + 6 * 3600e3).toISOString().slice(0, 10);

let ready = false;
async function tables(env: Env) {
  if (ready) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS net_usage_daily (day TEXT NOT NULL, mac TEXT NOT NULL, down INTEGER NOT NULL, up INTEGER NOT NULL, PRIMARY KEY (day, mac))"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS net_usage_last (ip TEXT PRIMARY KEY, epoch TEXT NOT NULL, down INTEGER NOT NULL, up INTEGER NOT NULL)"),
  ]);
  ready = true;
}

export async function ingestUsage(req: Request, env: Env): Promise<Response> {
  const ip = (await hmacHex(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
  const limit = (await (await env.SECURITY.get(env.SECURITY.idFromName(`rl:netu:${ip}`)).fetch("https://do/hit?limit=10&win=60000", { method: "POST" })).json()) as { ok: boolean };
  if (!limit.ok) return text("ERR rate_limited\n", 429);
  await ensureSchema(env);
  const k = new URL(req.url).searchParams.get("k") ?? "";
  const router = /^[a-f0-9]{48}$/.test(k) ? ((await env.DB.prepare("SELECT token_hash FROM net_router WHERE id=1").first()) as { token_hash: string } | null) : null;
  if (!router || !same(await sha256(k), router.token_hash)) return text("ERR bad_key\n", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 65536) return text("ERR too_large\n", 413);
  await tables(env);

  // "E <epoch>", "T <ip> <bytes sent>", "R <ip> <bytes received>", then the DHCP lease lines.
  let epoch = "";
  const totals = new Map<string, Count>(), leaseLines: string[] = [];
  for (const line of (await req.text()).slice(0, 65536).split("\n")) {
    const e = /^E ([\w-]{1,40})$/.exec(line), c = /^([TR]) ((?:\d{1,3}\.){3}\d{1,3}) (\d{1,15})$/.exec(line);
    if (e) epoch = e[1];
    else if (c) {
      if (totals.size >= 254 && !totals.has(c[2])) continue;
      const t = totals.get(c[2]) ?? { down: 0, up: 0 };
      t[c[1] === "T" ? "up" : "down"] = Number(c[3]);
      totals.set(c[2], t);
    } else leaseLines.push(line);
  }
  if (!epoch) return text("ERR invalid\n", 400);

  const macs = new Map<string, string>(parseLeases(leaseLines.join("\n")).map((l: { ip: string; mac: string }) => [l.ip, l.mac]));
  const last = new Map(((await env.DB.prepare("SELECT ip, epoch, down, up FROM net_usage_last").all()).results as (Count & { ip: string; epoch: string })[]).map((r) => [r.ip, r]));
  const day = dhakaDay(Date.now());
  // Monthly reset: everything before the 1st of this month is deleted.
  const q = [env.DB.prepare("DELETE FROM net_usage_daily WHERE day < ?").bind(day.slice(0, 8) + "01")];
  for (const [addr, t] of totals) {
    const mac = macs.get(addr);
    if (!mac) continue; // no lease: keep it for a later report
    const p = last.get(addr), cont = !!p && p.epoch === epoch;
    const down = cont && t.down >= p.down ? t.down - p.down : t.down;
    const up = cont && t.up >= p.up ? t.up - p.up : t.up;
    if (cont && !down && !up) continue; // nothing new, no database write
    q.push(env.DB.prepare("INSERT INTO net_usage_last(ip,epoch,down,up) VALUES(?,?,?,?) ON CONFLICT(ip) DO UPDATE SET epoch=excluded.epoch, down=excluded.down, up=excluded.up").bind(addr, epoch, t.down, t.up));
    if (down || up) q.push(env.DB.prepare("INSERT INTO net_usage_daily(day,mac,down,up) VALUES(?,?,?,?) ON CONFLICT(day,mac) DO UPDATE SET down=down+excluded.down, up=up+excluded.up").bind(day, mac, down, up));
  }
  await env.DB.batch(q);
  return text("OK\n");
}

// One entry per customer (all their devices together) and one per device that belongs to nobody.
export async function readUsage(env: Env): Promise<Response> {
  await ensureSchema(env);
  await tables(env);
  const now = Date.now(), today = dhakaDay(now), month = today.slice(0, 7);
  const [cs, ds, seen, on, use] = await env.DB.batch([
    env.DB.prepare("SELECT id, name FROM net_customers ORDER BY name COLLATE NOCASE"),
    env.DB.prepare("SELECT mac, customer_id FROM net_devices"),
    env.DB.prepare("SELECT mac, host FROM net_seen"),
    env.DB.prepare("SELECT mac FROM net_online WHERE at>?").bind(now - 180e3),
    env.DB.prepare("SELECT day, mac, down, up FROM net_usage_daily WHERE day >= ?").bind(month + "-01"),
  ]);
  type User = { name: string; online: boolean; days: Record<string, Count> };
  const users = new Map<string, User>(), owner = new Map<string, string>(), total: Record<string, Count> = {};
  const online = new Set((on.results as { mac: string }[]).map((r) => r.mac));
  const host = new Map((seen.results as { mac: string; host: string }[]).map((r) => [r.mac, r.host]));
  for (const c of cs.results as { id: number; name: string }[]) users.set(`c${c.id}`, { name: c.name, online: false, days: {} });
  for (const d of ds.results as { mac: string; customer_id: number }[]) owner.set(d.mac, `c${d.customer_id}`);
  const userOf = (mac: string): User => {
    const key = owner.get(mac) ?? mac;
    let u = users.get(key);
    if (!u) users.set(key, (u = { name: host.get(mac) || mac, online: false, days: {} }));
    return u;
  };
  for (const mac of online) userOf(mac).online = true;
  for (const r of use.results as (Count & { day: string; mac: string })[]) {
    for (const days of [userOf(r.mac).days, total]) {
      const t = (days[r.day] ??= { down: 0, up: 0 });
      t.down += r.down;
      t.up += r.up;
    }
  }
  return new Response(JSON.stringify({ ok: true, month, today, total, users: [...users.values()] }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
