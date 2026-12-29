// Network Control: customers, monthly billing and the router's blocked-MAC list.
// handleNet()       /api/net/*          owner panel, mounted from entry.ts after gate() (session + Origin + CSRF).
// handleNetRouter() /api/net/router/*   called by the OpenWrt router itself with its router key (no browser session).
// The router sits behind CGNAT, so the Worker never connects to it: the router pulls the list three times a minute (one full sync + two quick polls) and pushes its DHCP leases on the full sync.
import { hmacHex, rand, sha256, same } from "./crypto";
import { validYm, customerStatus, requiredMonth, dhakaNow, addMonths, monthDiff, validCustomer, parseLeases, cleanText, escHtml, normMac, extendBy, bnDateTime } from "./netpolicy.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
type Cust = { id: number; name: string; phone: string | null; package: string | null; fee: number; paid_through: string; enabled: number; manual_block: number; note: string | null; created_at: number; updated_at: number; extend_until: number | null };
type Settings = { due_day: number; title: string; message: string; pay_info: string; block_unknown: number; new_title: string; new_message: string; contact: string };
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const T = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const text = (d: string, status = 200) => new Response(d, { status, headers: T });
const ipHash = async (env: Env, req: Request) => (await hmacHex(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
const hit = async (env: Env, name: string, limit: number, win: number) => ((await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()) as { ok: boolean }).ok;
// Defaults for the new-user page (unknown devices). Stored in net_kv so older databases need no ALTER TABLE.
const NEW_DEFAULTS = { block_unknown: "0", new_title: "আপনি এখনো অনুমতি পাননি", new_message: "এই Wi‑Fi ব্যবহারের জন্য আপনার ডিভাইস এখনো যুক্ত করা হয়নি এবং আপনি কোনো টাকাও জমা দেননি। ইন্টারনেট চালু করতে নিচের নম্বরে যোগাযোগ করুন।", contact: "" };
const settings = async (env: Env): Promise<Settings> => {
  const base = ((await env.DB.prepare("SELECT due_day, title, message, pay_info FROM net_settings WHERE id=1").first()) as Omit<Settings, "block_unknown" | "new_title" | "new_message" | "contact"> | null) ?? { due_day: 10, title: "আপনার প্যাকেজের মেয়াদ শেষ", message: "ইন্টারনেট আবার চালু করতে বিল পরিশোধ করুন।", pay_info: "" };
  const kv: Record<string, string> = { ...NEW_DEFAULTS };
  for (const r of ((await env.DB.prepare("SELECT k, v FROM net_kv").all()).results as { k: string; v: string }[])) kv[r.k] = r.v;
  return { ...base, block_unknown: kv.block_unknown === "1" ? 1 : 0, new_title: kv.new_title, new_message: kv.new_message, contact: kv.contact };
};
const setKv = (env: Env, k: string, v: string) => env.DB.prepare("INSERT INTO net_kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v);

// Same statements as migrations/0011_network.sql, applied on first use so the section works even if the migration was not run by hand
// (the owner manages everything from a phone). Every statement is IF NOT EXISTS / OR IGNORE, so running it again changes nothing.
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS net_customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, package TEXT, fee INTEGER NOT NULL DEFAULT 0, paid_through TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, manual_block INTEGER NOT NULL DEFAULT 0, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS net_devices (mac TEXT PRIMARY KEY, customer_id INTEGER NOT NULL, label TEXT, created_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_net_devices_customer ON net_devices(customer_id)",
  "CREATE TABLE IF NOT EXISTS net_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, customer_name TEXT NOT NULL, months INTEGER NOT NULL, amount INTEGER NOT NULL, from_month TEXT NOT NULL, to_month TEXT NOT NULL, note TEXT, at INTEGER NOT NULL, session TEXT)",
  "CREATE INDEX IF NOT EXISTS idx_net_payments_customer ON net_payments(customer_id, at)",
  "CREATE TRIGGER IF NOT EXISTS net_payments_no_update BEFORE UPDATE ON net_payments BEGIN SELECT RAISE(ABORT, 'net_payments is append-only'); END",
  "CREATE TRIGGER IF NOT EXISTS net_payments_no_delete BEFORE DELETE ON net_payments BEGIN SELECT RAISE(ABORT, 'net_payments is append-only'); END",
  "CREATE TABLE IF NOT EXISTS net_seen (mac TEXT PRIMARY KEY, ip TEXT, host TEXT, last_seen INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS net_router (id INTEGER PRIMARY KEY CHECK (id = 1), token_hash TEXT NOT NULL, token_hint TEXT NOT NULL, created_at INTEGER NOT NULL, last_sync INTEGER, last_count INTEGER)",
  "CREATE TABLE IF NOT EXISTS net_settings (id INTEGER PRIMARY KEY CHECK (id = 1), due_day INTEGER NOT NULL DEFAULT 10, title TEXT NOT NULL, message TEXT NOT NULL, pay_info TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL)",
  "INSERT OR IGNORE INTO net_settings (id, due_day, title, message, pay_info, updated_at) VALUES (1, 10, 'আপনার প্যাকেজের মেয়াদ শেষ', 'ইন্টারনেট আবার চালু করতে মাসিক বিল পরিশোধ করুন। বিল পরিশোধের কয়েক মিনিটের মধ্যে সংযোগ চালু হয়ে যাবে।', '', 0)",
  "CREATE TABLE IF NOT EXISTS net_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, session TEXT, ip_hash TEXT)",
  "CREATE INDEX IF NOT EXISTS idx_net_audit_at ON net_audit(at)",
  "CREATE TRIGGER IF NOT EXISTS net_audit_no_update BEFORE UPDATE ON net_audit BEGIN SELECT RAISE(ABORT, 'net_audit is append-only'); END",
  "CREATE TRIGGER IF NOT EXISTS net_audit_no_delete BEFORE DELETE ON net_audit BEGIN SELECT RAISE(ABORT, 'net_audit is append-only'); END",
  "CREATE TABLE IF NOT EXISTS net_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS net_online (mac TEXT PRIMARY KEY, at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS net_usage_month (mac TEXT NOT NULL, month TEXT NOT NULL, down INTEGER NOT NULL, up INTEGER NOT NULL, PRIMARY KEY (mac, month))",
];
let schemaOk = false;
export async function ensureSchema(env: Env) {
  if (schemaOk) return;
  try { await env.DB.prepare("SELECT 1 FROM net_usage_month LIMIT 1").first(); schemaOk = true; return; } catch { /* tables missing */ }
  await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q)));
  schemaOk = true;
}
// extend_until (extra time given by hand) was added after 0011; add the column on first use so no migration has to be run.
let extOk = false;
export async function ensureExtend(env: Env) {
  if (extOk) return;
  try { await env.DB.prepare("SELECT extend_until FROM net_customers LIMIT 1").first(); }
  catch { await env.DB.prepare("ALTER TABLE net_customers ADD COLUMN extend_until INTEGER").run().catch(() => undefined); }
  extOk = true;
}

// Per-customer bill months added by hand in the panel (month, amount, paid / unpaid). They do not change when the net turns off;
// they are the bill the customer sees on the router page. Marking one paid records a payment; marking it unpaid again records the reverse.
let duesOk = false;
export async function ensureDues(env: Env) {
  if (duesOk) return;
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS net_dues (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, month TEXT NOT NULL, amount INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, paid_at INTEGER, note TEXT, created_at INTEGER NOT NULL, UNIQUE(customer_id, month))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_net_dues_customer ON net_dues(customer_id, paid)"),
  ]);
  duesOk = true;
}
type Due = { id: number; customer_id: number; month: string; amount: number; paid: number; paid_at: number | null; note: string | null };
const unpaidDues = async (env: Env): Promise<Map<number, Due[]>> => {
  const { results } = await env.DB.prepare("SELECT * FROM net_dues WHERE paid=0 ORDER BY month").all();
  const m = new Map<number, Due[]>(); for (const d of results as Due[]) { const l = m.get(d.customer_id) ?? []; l.push(d); m.set(d.customer_id, l); }
  return m;
};

type DevRow = { cid: number; mac: string; name: string; fee: number; paid_through: string; enabled: number; manual_block: number; extend_until: number | null };
export const devRows = async (env: Env): Promise<DevRow[]> => (await env.DB.prepare("SELECT d.mac, c.id AS cid, c.name, c.fee, c.paid_through, c.enabled, c.manual_block, c.extend_until FROM net_devices d JOIN net_customers c ON c.id=d.customer_id ORDER BY d.mac").all()).results as DevRow[];

// Every MAC that must not get internet right now (same rule as customerStatus, including extra time).
export const blockedMacs = (rows: DevRow[], now: number, dueDay: number): string[] => rows.filter((r) => customerStatus(r, now, dueDay).blocked).map((r) => r.mac);

// Lines for the router's Bangla pages. All text is HTML-escaped and free of "|", ";" and newlines.
// "D mac|name|total|behind|fee|month list|status|off text|bill list|bill total|bill count" per blocked device (bill page).
// total = unpaid monthly fees + bill months added by hand; "bill ..." = only the months added by hand in the panel.
// "A mac|name|on-until text|extended 0/1" per device with internet now (status page; on-until text empty = free, never stops).
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bn = (n: number | string) => String(n).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
const BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
const bnYm = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${BN_MONTHS[m - 1]} ${bn(y)}`; };
const field = (v: string) => escHtml(v).replace(/[|\r\n;]/g, " ");
const untilText = (off: number | null) => (off == null ? "" : bnDateTime(off - 60e3));
function billLines(rows: DevRow[], now: number, dueDay: number, dues: Map<number, Due[]> = new Map()): string[] {
  const out: string[] = [];
  for (const r of rows) {
    const st = customerStatus(r, now, dueDay);
    if (!st.blocked) { out.push(`A ${r.mac}|${field(r.name)}|${field(untilText(st.off_at))}|${st.extended ? 1 : 0}`); continue; }
    const months: string[] = [];
    for (let i = 1; i <= Math.min(st.behind, 12); i++) months.push(`${bnYm(addMonths(r.paid_through, i))} – ৳${bn(r.fee)}`);
    if (st.behind > 12) months.push(`আরও ${bn(st.behind - 12)} মাস`);
    const off = st.status === "expired" && st.off_at ? field(untilText(st.off_at)) : "";
    const own = (dues.get(r.cid) ?? []).slice(0, 24), ownSum = own.reduce((t, d) => t + d.amount, 0);
    const ownList = own.map((d) => field(`${bnYm(d.month)} – ৳${bn(d.amount)}${d.note ? ` (${d.note})` : ""}`)).join(";");
    out.push(`D ${r.mac}|${field(r.name)}|${bn(st.behind * r.fee + ownSum)}|${bn(st.behind)}|${bn(r.fee)}|${months.map(field).join(";")}|${st.status}|${off}|${ownList}|${bn(ownSum)}|${bn(own.length)}`);
  }
  return out;
}

export async function handleNet(req: Request, env: Env, a: { sh: string }): Promise<Response> {
  const url = new URL(req.url), p = url.pathname, m = req.method, now = Date.now(), ipH = await ipHash(env, req);
  await ensureSchema(env); await ensureExtend(env); await ensureDues(env);
  if (Number(req.headers.get("content-length") ?? 0) > 16384) return json({ error: "too_large" }, 413);
  if (!(await hit(env, `rl:net:${ipH}`, 300, 600e3))) return json({ error: "rate_limited" }, 429);
  const body = async () => ((await req.json().catch(() => ({}))) ?? {}) as Record<string, any>;
  const bad = (field: string) => json({ error: "invalid", field }, 400);
  const audit = (action: string, target: string | null = null) => env.DB.prepare("INSERT INTO net_audit(at,action,target,session,ip_hash) VALUES(?,?,?,?,?)").bind(now, action, target, a.sh.slice(0, 12), ipH);

  if (p === "/api/net/state" && m === "GET") {
    const s = await settings(env);
    const up = await env.DB.prepare("SELECT mac FROM net_online WHERE at>?").bind(now - 180e3).all();
    const online = new Set((up.results as { mac: string }[]).map((x) => x.mac));
    const used = await env.DB.prepare("SELECT mac, down, up FROM net_usage_month WHERE month=?").bind(dhakaNow(now).ym).all();
    const use = new Map((used.results as { mac: string; down: number; up: number }[]).map((x) => [x.mac, x]));
    const sum = (macs: string[]) => macs.reduce((t, m) => ({ down: t.down + (use.get(m)?.down ?? 0), up: t.up + (use.get(m)?.up ?? 0) }), { down: 0, up: 0 });
    const [cs, ds, seen, router, pays, dsum] = await Promise.all([
      env.DB.prepare("SELECT * FROM net_customers ORDER BY name COLLATE NOCASE").all(),
      env.DB.prepare("SELECT mac, customer_id, label FROM net_devices").all(),
      env.DB.prepare("SELECT mac, ip, host, last_seen FROM net_seen WHERE last_seen>? ORDER BY last_seen DESC LIMIT 200").bind(now - 30 * 86400e3).all(),
      env.DB.prepare("SELECT token_hint, created_at, last_sync, last_count FROM net_router WHERE id=1").first(),
      env.DB.prepare("SELECT COALESCE(SUM(amount),0) total, COUNT(*) n FROM net_payments WHERE at>=?").bind(Date.parse(dhakaNow(now).ym + "-01T00:00:00+06:00")).first(),
      env.DB.prepare("SELECT customer_id, COUNT(*) n, SUM(amount) t FROM net_dues WHERE paid=0 GROUP BY customer_id").all(),
    ]);
    const bill = new Map((dsum.results as { customer_id: number; n: number; t: number }[]).map((x) => [x.customer_id, x]));
    const devs = new Map<number, { mac: string; label: string | null }[]>();
    for (const d of ds.results as { mac: string; customer_id: number; label: string | null }[]) { const l = devs.get(d.customer_id) ?? []; l.push({ mac: d.mac, label: d.label }); devs.set(d.customer_id, l); }
    const customers = (cs.results as Cust[]).map((c) => ({ ...c, devices: devs.get(c.id) ?? [], online: (devs.get(c.id) ?? []).some((d) => online.has(d.mac)), ...sum((devs.get(c.id) ?? []).map((d) => d.mac)), ...customerStatus(c, now, s.due_day), bill_count: bill.get(c.id)?.n ?? 0, bill_total: bill.get(c.id)?.t ?? 0 }));
    const owner = new Map<string, string>(); for (const c of customers) for (const d of c.devices) owner.set(d.mac, c.name);
    return json({ ok: true, now: { ...dhakaNow(now), required: requiredMonth(now, s.due_day) }, settings: s, router: router ?? null, month: pays, customers, seen: (seen.results as { mac: string }[]).map((x) => ({ ...x, owner: owner.get(x.mac) ?? null, online: online.has(x.mac), ...sum([x.mac]) })), total: sum([...use.keys()]) });
  }

  if (p === "/api/net/customers" && m === "POST") {
    const r = validCustomer(await body()); if (r.bad) return bad(r.bad); const v = r.v!;
    if ((((await env.DB.prepare("SELECT COUNT(*) n FROM net_customers").first()) as { n: number }).n) >= 500) return json({ error: "limit" }, 409);
    for (const d of v.devices) if (await env.DB.prepare("SELECT 1 FROM net_devices WHERE mac=?").bind(d.mac).first()) return json({ error: "mac_taken", mac: d.mac }, 409);
    const ins = await env.DB.prepare("INSERT INTO net_customers(name,phone,package,fee,paid_through,enabled,manual_block,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(v.name, v.phone || null, v.package || null, v.fee, v.paid_through, v.enabled, v.manual_block, v.note || null, now, now).run();
    const id = Number(ins.meta.last_row_id);
    await env.DB.batch([...v.devices.map((d: { mac: string; label: string }) => env.DB.prepare("INSERT INTO net_devices(mac,customer_id,label,created_at) VALUES(?,?,?,?)").bind(d.mac, id, d.label || null, now)), audit("customer_add", String(id))]);
    return json({ ok: true, id });
  }

  // Bill months of one customer: GET list, POST { month, amount, note } adds (or changes the amount of) a month.
  const dm = /^\/api\/net\/customers\/(\d{1,9})\/dues$/.exec(p);
  if (dm) {
    const id = Number(dm[1]), c = (await env.DB.prepare("SELECT id, name, fee FROM net_customers WHERE id=?").bind(id).first()) as { id: number; name: string; fee: number } | null;
    if (!c) return json({ error: "not_found" }, 404);
    if (m === "GET") return json({ ok: true, dues: (await env.DB.prepare("SELECT id, month, amount, paid, paid_at, note FROM net_dues WHERE customer_id=? ORDER BY month DESC").bind(id).all()).results });
    if (m === "POST") {
      const b = await body(), amount = Number(b.amount), note = cleanText(b.note, 60) || null;
      if (!validYm(b.month)) return bad("month");
      if (!Number.isInteger(amount) || amount < 1 || amount > 10000000) return bad("amount");
      if ((((await env.DB.prepare("SELECT COUNT(*) n FROM net_dues WHERE customer_id=?").bind(id).first()) as { n: number }).n) >= 120) return json({ error: "limit" }, 409);
      const old = (await env.DB.prepare("SELECT paid FROM net_dues WHERE customer_id=? AND month=?").bind(id, b.month).first()) as { paid: number } | null;
      if (old?.paid) return json({ error: "already_paid" }, 409);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO net_dues(customer_id,month,amount,paid,note,created_at) VALUES(?,?,?,0,?,?) ON CONFLICT(customer_id,month) DO UPDATE SET amount=excluded.amount, note=excluded.note").bind(id, b.month, amount, note, now),
        audit("due_add", String(id)),
      ]);
      return json({ ok: true });
    }
    return json({ error: "method_not_allowed" }, 405);
  }
  // One bill month: PUT { paid } marks it paid / unpaid, PUT { amount } changes the amount of an unpaid month, DELETE removes it.
  const du = /^\/api\/net\/dues\/(\d{1,9})$/.exec(p);
  if (du) {
    const d = (await env.DB.prepare("SELECT d.*, c.name FROM net_dues d JOIN net_customers c ON c.id=d.customer_id WHERE d.id=?").bind(Number(du[1])).first()) as (Due & { name: string }) | null;
    if (!d) return json({ error: "not_found" }, 404);
    if (m === "DELETE") { await env.DB.batch([env.DB.prepare("DELETE FROM net_dues WHERE id=?").bind(d.id), audit("due_delete", String(d.customer_id))]); return json({ ok: true }); }
    if (m === "PUT") {
      const b = await body();
      if (b.amount !== undefined) {
        const amount = Number(b.amount);
        if (!Number.isInteger(amount) || amount < 1 || amount > 10000000) return bad("amount");
        if (d.paid) return json({ error: "already_paid" }, 409);
        await env.DB.batch([env.DB.prepare("UPDATE net_dues SET amount=? WHERE id=?").bind(amount, d.id), audit("due_amount", String(d.customer_id))]);
        return json({ ok: true });
      }
      const paid = b.paid === true;
      if (!!d.paid === paid) return json({ ok: true });
      // net_payments is append-only: paying adds the amount, marking unpaid again adds the same amount as minus (so "Collected this month" stays right).
      await env.DB.batch([
        env.DB.prepare("UPDATE net_dues SET paid=?, paid_at=? WHERE id=?").bind(paid ? 1 : 0, paid ? now : null, d.id),
        env.DB.prepare("INSERT INTO net_payments(customer_id,customer_name,months,amount,from_month,to_month,note,at,session) VALUES(?,?,?,?,?,?,?,?,?)").bind(d.customer_id, d.name, 1, paid ? d.amount : -d.amount, d.month, d.month, paid ? "Bill paid" : "Bill marked unpaid again", now, a.sh.slice(0, 12)),
        audit(paid ? "due_paid" : "due_unpaid", String(d.customer_id)),
      ]);
      return json({ ok: true });
    }
    return json({ error: "method_not_allowed" }, 405);
  }

  const cm = /^\/api\/net\/customers\/(\d{1,9})(\/pay|\/extend)?$/.exec(p);
  if (cm) {
    const id = Number(cm[1]), c = (await env.DB.prepare("SELECT * FROM net_customers WHERE id=?").bind(id).first()) as Cust | null;
    if (!c) return json({ error: "not_found" }, 404);
    if (cm[2] === "/extend" && m === "POST") { // extra time without payment: { days } adds days, { until } sets a moment, { clear: true } removes it
      const b = await body(), s = await settings(env);
      let until: number | null;
      if (b.clear === true) until = null;
      else if (b.until !== undefined) { until = Number(b.until); if (!Number.isFinite(until) || until <= now || until > now + 400 * 86400e3) return bad("until"); until = Math.round(until); }
      else { const days = Number(b.days); if (!Number.isInteger(days) || days < 1 || days > 90) return bad("days"); until = extendBy({ ...c, extend_until: c.extend_until }, now, s.due_day, days); }
      if (Number(c.fee) === 0) return bad("fee");
      await env.DB.batch([env.DB.prepare("UPDATE net_customers SET extend_until=?, updated_at=? WHERE id=?").bind(until, now, id), audit(until ? "extend" : "extend_clear", String(id))]);
      return json({ ok: true, ...customerStatus({ ...c, extend_until: until }, now, s.due_day) });
    }
    if (cm[2] === "/pay" && m === "POST") { // record a cash payment: extends paid_through by N months
      const b = await body(), months = Number(b.months ?? 1), amount = Number(c.fee) === 0 ? 0 : b.amount === undefined || b.amount === "" ? c.fee * months : Number(b.amount); // a free customer never adds money
      if (!Number.isInteger(months) || months < 1 || months > 24) return bad("months");
      if (!Number.isInteger(amount) || amount < 0 || amount > 10000000) return bad("amount");
      // A customer more than a year behind starts again from last month instead of paying off every old month.
      const s = await settings(env), req0 = requiredMonth(now, s.due_day);
      const base = monthDiff(req0, c.paid_through) > 12 ? addMonths(req0, -1) : c.paid_through, to = addMonths(base, months);
      await env.DB.batch([
        env.DB.prepare("UPDATE net_customers SET paid_through=?, updated_at=? WHERE id=?").bind(to, now, id),
        env.DB.prepare("INSERT INTO net_payments(customer_id,customer_name,months,amount,from_month,to_month,note,at,session) VALUES(?,?,?,?,?,?,?,?,?)").bind(id, c.name, months, amount, addMonths(base, 1), to, cleanText(b.note, 120) || null, now, a.sh.slice(0, 12)),
        audit("payment", String(id)),
      ]);
      return json({ ok: true, paid_through: to });
    }
    if (!cm[2] && m === "PUT") {
      const r = validCustomer(await body()); if (r.bad) return bad(r.bad); const v = r.v!;
      for (const d of v.devices) { const o = (await env.DB.prepare("SELECT customer_id FROM net_devices WHERE mac=?").bind(d.mac).first()) as { customer_id: number } | null; if (o && o.customer_id !== id) return json({ error: "mac_taken", mac: d.mac }, 409); }
      await env.DB.batch([
        env.DB.prepare("UPDATE net_customers SET name=?, phone=?, package=?, fee=?, paid_through=?, enabled=?, manual_block=?, note=?, updated_at=? WHERE id=?").bind(v.name, v.phone || null, v.package || null, v.fee, v.paid_through, v.enabled, v.manual_block, v.note || null, now, id),
        env.DB.prepare("DELETE FROM net_devices WHERE customer_id=?").bind(id),
        ...v.devices.map((d: { mac: string; label: string }) => env.DB.prepare("INSERT INTO net_devices(mac,customer_id,label,created_at) VALUES(?,?,?,?)").bind(d.mac, id, d.label || null, now)),
        audit("customer_edit", String(id)),
      ]);
      return json({ ok: true });
    }
    if (!cm[2] && m === "DELETE") {
      await env.DB.batch([env.DB.prepare("DELETE FROM net_devices WHERE customer_id=?").bind(id), env.DB.prepare("DELETE FROM net_dues WHERE customer_id=?").bind(id), env.DB.prepare("DELETE FROM net_customers WHERE id=?").bind(id), audit("customer_delete", String(id))]);
      return json({ ok: true });
    }
    if (!cm[2] && m === "GET") {
      const { results } = await env.DB.prepare("SELECT id, months, amount, from_month, to_month, note, at FROM net_payments WHERE customer_id=? ORDER BY at DESC LIMIT 60").bind(id).all();
      return json({ ok: true, payments: results });
    }
    return json({ error: "method_not_allowed" }, 405);
  }

  if (p === "/api/net/payments" && m === "GET") {
    const { results } = await env.DB.prepare("SELECT id, customer_id, customer_name, months, amount, from_month, to_month, note, at FROM net_payments ORDER BY at DESC LIMIT 100").all();
    return json({ ok: true, payments: results });
  }

  if (p === "/api/net/settings" && m === "PUT") {
    const b = await body(), due = Number(b.due_day);
    if (!Number.isInteger(due) || due < 1 || due > 28) return bad("due_day");
    const title = cleanText(b.title, 80), message = cleanText(b.message, 400), pay = cleanText(b.pay_info, 200);
    if (!title) return bad("title"); if (!message) return bad("message");
    const cur = await settings(env);
    const newTitle = b.new_title === undefined ? cur.new_title : cleanText(b.new_title, 80), newMsg = b.new_message === undefined ? cur.new_message : cleanText(b.new_message, 400);
    const contact = b.contact === undefined ? cur.contact : cleanText(b.contact, 60), strict = b.block_unknown === undefined ? cur.block_unknown : b.block_unknown === true ? 1 : 0;
    if (!newTitle) return bad("new_title"); if (!newMsg) return bad("new_message");
    await env.DB.batch([
      env.DB.prepare("UPDATE net_settings SET due_day=?, title=?, message=?, pay_info=?, updated_at=? WHERE id=1").bind(due, title, message, pay, now),
      setKv(env, "new_title", newTitle), setKv(env, "new_message", newMsg), setKv(env, "contact", contact), setKv(env, "block_unknown", String(strict)),
      audit(strict !== cur.block_unknown ? (strict ? "settings_block_unknown_on" : "settings_block_unknown_off") : "settings"),
    ]);
    return json({ ok: true });
  }

  // New router key. Shown once; only its hash is stored. Generating a new one disconnects the old router setup.
  if (p === "/api/net/router/key" && m === "POST") {
    const token = rand(24);
    await env.DB.batch([env.DB.prepare("INSERT INTO net_router(id,token_hash,token_hint,created_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash, token_hint=excluded.token_hint, created_at=excluded.created_at, last_sync=NULL, last_count=NULL").bind(await sha256(token), token.slice(-4), now), audit("router_key")]);
    return json({ ok: true, token, install: `wget -qO- "${url.origin}/api/net/router/install?k=${token}" | sh` });
  }

  if (p === "/api/net/mac" && m === "GET") return json({ ok: true, mac: normMac(url.searchParams.get("v") ?? "") }); // UI helper
  return json({ error: "not_found" }, 404);
}

// ---------- router side (no session; router key in ?k=) ----------
async function routerAuth(req: Request, env: Env): Promise<boolean> {
  const k = new URL(req.url).searchParams.get("k") ?? "";
  if (!/^[a-f0-9]{48}$/.test(k)) return false;
  const r = (await env.DB.prepare("SELECT token_hash FROM net_router WHERE id=1").first()) as { token_hash: string } | null;
  return !!r && same(await sha256(k), r.token_hash);
}

export async function handleNetRouter(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url), p = url.pathname, m = req.method, now = Date.now(), ipH = await ipHash(env, req);
  if (!(await hit(env, `rl:netr:${ipH}`, 40, 60e3))) return text("ERR rate_limited\n", 429);
  await ensureSchema(env); await ensureExtend(env); await ensureDues(env);
  if (!(await routerAuth(req, env))) return text("ERR bad_key\n", 403);

  // Called by /usr/bin/netctl-online once a minute: lease lines of the devices that are on the network right now.
  if (p === "/api/net/router/online" && m === "POST") {
    if (Number(req.headers.get("content-length") ?? 0) > 65536) return text("ERR too_large\n", 413);
    // Line: "<1 = here now, else 0> mac ip host <bytes down> <bytes up>", the bytes since the last report. Only this month is kept.
    const rows = (await req.text().catch(() => "")).split("\n"), month = dhakaNow(now).ym;
    const q = rows.flatMap((line) => {
      const l = parseLeases(line)[0], f = line.trim().split(/\s+/); if (!l) return [];
      const down = Number(f[4]) || 0, up = Number(f[5]) || 0, out = [];
      if (f[0] !== "0") out.push(env.DB.prepare("INSERT INTO net_online(mac,at) VALUES(?,?) ON CONFLICT(mac) DO UPDATE SET at=excluded.at").bind(l.mac, now));
      if (down >= 0 && up >= 0 && down + up > 0 && down + up < 1e12) out.push(env.DB.prepare("INSERT INTO net_usage_month(mac,month,down,up) VALUES(?,?,?,?) ON CONFLICT(mac,month) DO UPDATE SET down=down+excluded.down, up=up+excluded.up").bind(l.mac, month, down, up));
      return out;
    }).slice(0, 512);
    await env.DB.batch([env.DB.prepare("DELETE FROM net_usage_month WHERE month<?").bind(month), ...q]);
    return text("OK\n");
  }

  // Called by /usr/bin/netctl-sync: a full sync once a minute (body = /tmp/dhcp.leases) and a quick poll (?fast=1, empty body) at 20 s and 40 s.
  // The quick poll sends no leases and writes nothing to the database, it only returns the lists, so a Block/Unblock from the panel
  // reaches the router within about 20 seconds without extra database writes.
  // Answer: "OK <blocked count> <block unknown 0|1>", then "B <mac>" per blocked device, "K <mac>" per registered device
  // "D ..." per blocked device with its bill and "A ..." per device with internet (see billLines).
  // Blocked registered devices see the billing page; with block_unknown=1, devices not registered at all see the new-user page.
  if (p === "/api/net/router/sync" && m === "POST") {
    if (Number(req.headers.get("content-length") ?? 0) > 65536) return text("ERR too_large\n", 413);
    const fast = url.searchParams.get("fast") === "1";
    const leases = fast ? [] : parseLeases(await req.text().catch(() => ""));
    const s = await settings(env), rows = await devRows(env), macs = blockedMacs(rows, now, s.due_day);
    const known = rows.map((r) => r.mac);
    const bills = billLines(rows, now, s.due_day, await unpaidDues(env));
    if (!fast) await env.DB.batch([
      ...leases.map((l) => env.DB.prepare("INSERT INTO net_seen(mac,ip,host,last_seen) VALUES(?,?,?,?) ON CONFLICT(mac) DO UPDATE SET ip=excluded.ip, host=CASE WHEN excluded.host<>'' THEN excluded.host ELSE net_seen.host END, last_seen=excluded.last_seen").bind(l.mac, l.ip, l.host, now)),
      env.DB.prepare("UPDATE net_router SET last_sync=?, last_count=? WHERE id=1").bind(now, macs.length),
    ]);
    // "N" due notice and "C" payment info/contact (HTML for the bill page), "PB" / "PN" the full billing and new-user pages, each on one line.
    const texts = `N ${noticeHtml(s)}\nC ${payContactHtml(s)}\nPB ${oneLine(portalPage(s))}\nPN ${oneLine(newUserPage(s))}\n`;
    return text(`OK ${macs.length} ${s.block_unknown}\n${macs.map((x) => `B ${x}\n`).join("")}${known.map((x) => `K ${x}\n`).join("")}${bills.map((x) => x + "\n").join("")}${texts}`);
  }

  // One-time installer: wget -qO- "<origin>/api/net/router/install?k=<key>" | sh
  if (p === "/api/net/router/install" && m === "GET") return text(installScript(url.origin, url.searchParams.get("k")!, await settings(env)));
  return text("ERR not_found\n", 404);
}

const PAGE_CSS = `body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b0c;color:#fff;font-family:system-ui,sans-serif}.c{max-width:420px;width:100%;margin:24px;padding:28px;border:1px solid rgba(255,255,255,.16);border-radius:18px;background:rgba(255,255,255,.06);text-align:center}h1{font-size:22px;margin:12px 0}p{line-height:1.6;color:rgba(255,255,255,.75)}.pay{display:block;margin-top:16px;padding:12px;border-radius:12px;background:rgba(255,255,255,.1);color:#fff;text-decoration:none;font-size:16px;font-weight:600;white-space:pre-line}.i{font-size:44px}.big{display:block;margin-top:20px;padding:18px;border-radius:14px;background:#22c55e;color:#04140a;text-decoration:none;font-size:20px;font-weight:800}.total{font-size:56px;font-weight:900;margin:8px 0;color:#fbbf24}.lbl{font-size:15px;color:rgba(255,255,255,.7)}ul{list-style:none;padding:0;margin:16px 0 0;text-align:left}li{padding:8px 0;border-top:1px solid rgba(255,255,255,.1);font-size:14px;color:rgba(255,255,255,.8)}.until{font-size:26px}.back{display:inline-block;margin-top:16px;color:rgba(255,255,255,.6);font-size:14px}summary{list-style:none;cursor:pointer}summary::-webkit-details-marker{display:none}details[open] summary{background:#16a34a}.none{margin-top:14px}`;
function noticePage(title: string, message: string, extra: string, contact: string, billButton = false): string {
  const tel = contact.replace(/[^0-9+]/g, "");
  const call = contact ? `<a class="pay" href="tel:${escHtml(tel)}">&#128222; ${escHtml(contact)}</a>` : "";
  const ex = extra ? `<div class="pay">${escHtml(extra)}</div>` : "";
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${billButton ? `<meta http-equiv="refresh" content="0;url=/cgi-bin/bill">` : ""}<title>${escHtml(title)}</title>
<style>${PAGE_CSS}</style></head>
<body><div class="c"><div class="i">&#9888;&#65039;</div><h1>${escHtml(title)}</h1><p>${escHtml(message)}</p>${billButton ? `<a class="big" href="/cgi-bin/bill">আপনার বিল দেখতে ক্লিক করুন</a>` : ""}${ex}${call}</div></body></html>
`;
}
// Billing page: registered customer whose month is unpaid (or blocked by hand).
const portalPage = (s: Settings) => noticePage(s.title, s.message, s.pay_info, s.contact, true);
// New-user page: device that is not registered to any customer (only when "block unknown devices" is on).
const newUserPage = (s: Settings) => noticePage(s.new_title, s.new_message, "", s.contact);
// Texts the router shows. They are sent with every sync, so a message edited in the panel reaches the router within a minute
// (no reboot or reinstall). "'" and NETCTL_EOF are removed because the installer also embeds them in single-quoted shell text.
const payContactHtml = (s: Settings) => ((s.pay_info ? `<div class="pay">${escHtml(s.pay_info)}</div>` : "") + (s.contact ? `<a class="pay" href="tel:${escHtml(s.contact.replace(/[^0-9+]/g, ""))}">&#128222; ${escHtml(s.contact)}</a>` : "")).replace(/'/g, "&#39;").replace(/NETCTL_EOF/g, "");
const noticeHtml = (s: Settings) => `<h1>${escHtml(s.title)}</h1><p>${escHtml(s.message)}</p>`.replace(/'/g, "&#39;").replace(/NETCTL_EOF/g, "");
const oneLine = (h: string) => h.replace(/[\r\n]+/g, "").replace(/NETCTL_EOF/g, "");

function installScript(origin: string, key: string, s: Settings): string {
  const page = portalPage(s).replace(/NETCTL_EOF/g, ""), page2 = newUserPage(s).replace(/NETCTL_EOF/g, "");
  // pay info + contact for the bill page; "'" removed because the CGI prints it inside single quotes.
  const PAY_CONTACT = payContactHtml(s);
  // Generic due notice (title + message from Settings) shown on the bill page when the phone's own bill line is not available yet.
  const NOTICE = noticeHtml(s);
  return `#!/bin/sh
# Network Control installer for OpenWrt (generated by your vault). Safe to run again: it replaces its own files only.
set -e
echo "[1/5] Saving router key"
mkdir -p /etc/netctl /www-netctl /www-netctl-new
cat > /etc/netctl/config <<'NETCTL_EOF'
URL='${origin}'
KEY='${key}'
NETCTL_EOF
chmod 600 /etc/netctl/config

echo "[2/5] Firewall rules (unpaid: billing page; unknown devices: new-user page when enabled)"
cat > /etc/netctl/netctl.nft <<'NETCTL_EOF'
table inet netctl {
  set blocked { type ether_addr; }
  set known { type ether_addr; }
  set guard { type ifname; }
  chain netctl_fwd {
    type filter hook forward priority -5; policy accept;
    ether saddr @blocked meta l4proto tcp reject with tcp reset
    ether saddr @blocked drop
    iifname @guard ether saddr != @known meta l4proto tcp reject with tcp reset
    iifname @guard ether saddr != @known drop
  }
  chain netctl_pre {
    type nat hook prerouting priority -105; policy accept;
    fib daddr type local accept
    ether saddr @blocked udp dport 53 redirect to :53
    ether saddr @blocked tcp dport 53 redirect to :53
    ether saddr @blocked tcp dport 80 redirect to :8081
    iifname @guard ether saddr != @known udp dport 53 redirect to :53
    iifname @guard ether saddr != @known tcp dport 53 redirect to :53
    iifname @guard ether saddr != @known tcp dport 80 redirect to :8082
  }
}
NETCTL_EOF
nft delete table inet netctl 2>/dev/null || true
# TCP is refused at once (HTTPS / DoT probes of the phone fail fast, so the sign-in prompt is not delayed by timeouts).
# If this router's nft cannot do "reject", fall back to the old plain drop so blocking never stops working.
if ! nft -f /etc/netctl/netctl.nft 2>/dev/null; then
  echo "reject not supported here, using plain drop"
  sed -i '/reject with tcp reset/d' /etc/netctl/netctl.nft
  nft -f /etc/netctl/netctl.nft
fi

echo "[3/5] Billing page on port 8081, new-user page on port 8082"
cat > /www-netctl/index.html <<'NETCTL_EOF'
${page}NETCTL_EOF
uci -q delete uhttpd.netctl || true
uci set uhttpd.netctl=uhttpd
uci add_list uhttpd.netctl.listen_http='0.0.0.0:8081'
uci set uhttpd.netctl.home='/www-netctl'
uci set uhttpd.netctl.error_page='/index.html'
uci set uhttpd.netctl.no_dirlists='1'
mkdir -p /www-netctl/cgi-bin
cat > /www-netctl/cgi-bin/bill <<'NETCTL_EOF'
#!/bin/sh
# Shows the bill of the phone that opens it: IP -> MAC (DHCP leases / neighbour table) -> line in /tmp/netctl.bills.
IP="$REMOTE_ADDR"
MAC=$(awk -v ip="$IP" '$3==ip {print $2; exit}' /tmp/dhcp.leases 2>/dev/null)
[ -n "$MAC" ] || MAC=$(ip neigh show "$IP" 2>/dev/null | awk '{for(i=1;i<NF;i++) if($i=="lladdr"){print $(i+1); exit}}')
MAC=$(echo "$MAC" | tr 'A-F' 'a-f' | grep -E '^([0-9a-f]{2}:){5}[0-9a-f]{2}$')
LINE=""; ON=""
[ -n "$MAC" ] && LINE=$(grep "^$MAC|" /tmp/netctl.bills 2>/dev/null | head -n 1)
[ -n "$MAC" ] && [ -z "$LINE" ] && ON=$(grep "^$MAC|" /tmp/netctl.active 2>/dev/null | head -n 1)
echo "Content-Type: text/html; charset=utf-8"
echo "Cache-Control: no-store"
echo ""
echo '<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>আপনার বিল</title><style>${PAGE_CSS}</style></head><body><div class="c">'
if [ -n "$ON" ]; then
  IFS='|' read -r M NAME UNTIL EXT <<EOF2
$ON
EOF2
  echo "<div class='lbl'>$NAME</div><div class='i'>&#9989;</div><h1>আপনার ইন্টারনেট চালু আছে</h1>"
  if [ -z "$UNTIL" ]; then
    echo '<p>আপনার সংযোগের কোনো মেয়াদ নেই।</p>'
  else
    echo "<div class='lbl'>ইন্টারনেট চালু থাকবে</div><div class='total until'>$UNTIL</div><div class='lbl'>পর্যন্ত</div>"
    [ "$EXT" = "1" ] && echo '<p>আপনাকে অতিরিক্ত সময় দেওয়া হয়েছে। এই সময়ের মধ্যে বিল পরিশোধ করুন।</p>'
    echo '<p>এর আগে বিল পরিশোধ করলে সংযোগ চালু থাকবে।</p>'
  fi
elif [ -z "$LINE" ]; then
  if [ -f /tmp/netctl.notice ]; then cat /tmp/netctl.notice; else echo '${NOTICE}'; fi
  echo '<p class="lbl">আপনার বিলের বিস্তারিত কিছুক্ষণ পর দেখা যাবে। পরে আবার চেষ্টা করুন অথবা যোগাযোগ করুন।</p>'
else
  IFS='|' read -r M NAME TOTAL BEHIND FEE MONTHS ST OFF DUES DTOTAL DCOUNT <<EOF2
$LINE
EOF2
  echo "<div class='lbl'>$NAME</div>"
  [ -n "$OFF" ] && [ "$ST" = "expired" ] && echo "<div class='lbl'>ইন্টারনেট চালু ছিল $OFF পর্যন্ত</div>"
  # Blocked by hand in the panel (or connection turned off): block page, no bill.
  # Expired with no unpaid month (exact end time reached, or a free account): expiry page. Expired with unpaid months: the bill.
  if [ "$ST" = "blocked" ] || [ "$ST" = "disabled" ]; then
    echo '<div class="i">&#128683;</div><h1>আপনার সংযোগ বন্ধ রাখা হয়েছে</h1><p>আপনার ইন্টারনেট সংযোগটি বন্ধ করা হয়েছে। বিস্তারিত জানতে যোগাযোগ করুন।</p>'
  elif [ "$BEHIND" = "০" ] || [ -z "$BEHIND" ]; then
    echo '<div class="i">&#9200;</div><h1>আপনার ইন্টারনেটের মেয়াদ শেষ</h1><p>ইন্টারনেট আবার চালু করতে বিল পরিশোধ করুন অথবা যোগাযোগ করুন।</p>'
    # Big button: tap to open the bill (total + the months that are due, as added in the panel).
    echo "<details><summary class='big'>আপনার বিল দেখতে ক্লিক করুন</summary>"
    if [ -n "$DUES" ]; then
      echo "<div class='lbl'>মোট বকেয়া বিল</div><div class='total'>৳$DTOTAL</div><div class='lbl'>$DCOUNT মাসের বিল বাকি</div><ul>"
      echo "$DUES" | tr ';' '\n' | while read -r L; do [ -n "$L" ] && echo "<li>$L</li>"; done
      echo '</ul>'
    else
      echo "<p class='none'>কোনো বকেয়া বিল নেই।</p>"
    fi
    echo '</details>'
  else
    echo "<div class='lbl'>মোট বকেয়া বিল</div><div class='total'>৳$TOTAL</div><div class='lbl'>$BEHIND মাসের বিল বাকি · মাসিক ৳$FEE</div><ul>"
    echo "$MONTHS" | tr ';' '\n' | while read -r L; do [ -n "$L" ] && echo "<li>$L</li>"; done
    echo "$DUES" | tr ';' '\n' | while read -r L; do [ -n "$L" ] && echo "<li>$L</li>"; done
    echo '</ul>'
  fi
fi
if [ -f /tmp/netctl.pay ]; then cat /tmp/netctl.pay; else echo '${PAY_CONTACT}'; fi
echo '<a class="back" href="/">&larr; ফিরে যান</a></div></body></html>'
NETCTL_EOF
chmod 755 /www-netctl/cgi-bin/bill
uci set uhttpd.netctl.cgi_prefix='/cgi-bin'
cat > /www-netctl-new/index.html <<'NETCTL_EOF'
${page2}NETCTL_EOF
uci -q delete uhttpd.netctlnew || true
uci set uhttpd.netctlnew=uhttpd
uci add_list uhttpd.netctlnew.listen_http='0.0.0.0:8082'
uci set uhttpd.netctlnew.home='/www-netctl-new'
uci set uhttpd.netctlnew.error_page='/index.html'
uci set uhttpd.netctlnew.no_dirlists='1'
uci commit uhttpd
/etc/init.d/uhttpd restart

echo "[4/5] Sync script (3 times a minute)"
cat > /usr/bin/netctl-sync <<'NETCTL_EOF'
#!/bin/sh
# Pulls the blocked and registered MAC lists from the vault and sends the DHCP leases. If the vault cannot be reached the last lists stay in force.
# "netctl-sync fast" is the quick poll (no leases sent): it only refreshes the lists, so a Block from the panel reaches the router within seconds.
. /etc/netctl/config
nft list set inet netctl guard >/dev/null 2>&1 || { nft delete table inet netctl 2>/dev/null; nft -f /etc/netctl/netctl.nft; }
Q=""; W=25
if [ "$1" = "fast" ]; then L=/tmp/netctl.empty; : > "$L"; Q="&fast=1"; W=10; else L=/tmp/dhcp.leases; [ -f "$L" ] || : > "$L"; fi
R=/tmp/netctl.resp
rm -f "$R"
wget -q -T "$W" -O "$R" --post-file="$L" "$URL/api/net/router/sync?k=$KEY$Q" || { echo "$(date) unreachable" > /tmp/netctl.last; exit 0; }
[ "$(head -n 1 "$R" | cut -d' ' -f1)" = "OK" ] || { echo "$(date) bad answer: $(head -n 1 "$R")" > /tmp/netctl.last; exit 0; }
B=$(grep -E '^B ([0-9a-f]{2}:){5}[0-9a-f]{2}$' "$R" | cut -d' ' -f2 | tr '\\n' ',' | sed 's/,$//')
K=$(grep -E '^K ([0-9a-f]{2}:){5}[0-9a-f]{2}$' "$R" | cut -d' ' -f2 | tr '\\n' ',' | sed 's/,$//')
S=$(head -n 1 "$R" | cut -d' ' -f3)
{
  echo "flush set inet netctl blocked"; echo "flush set inet netctl known"; echo "flush set inet netctl guard"
  if [ -n "$B" ]; then echo "add element inet netctl blocked { $B }"; fi
  if [ -n "$K" ]; then echo "add element inet netctl known { $K }"; fi
  if [ "$S" = "1" ]; then echo 'add element inet netctl guard { "br-lan" }'; fi
} > /tmp/netctl.cmd
grep '^D ' "$R" | cut -c3- > /tmp/netctl.bills.new; mv /tmp/netctl.bills.new /tmp/netctl.bills
grep '^A ' "$R" | cut -c3- > /tmp/netctl.active.new; mv /tmp/netctl.active.new /tmp/netctl.active
# Texts edited in the vault: notice + payment info live in /tmp (read by the bill page); the two full pages are rewritten only when they
# changed (flash is not written every minute). An answer without these lines (older vault) leaves everything as it is.
if grep -q '^N ' "$R"; then grep '^N ' "$R" | head -n 1 | cut -c3- > /tmp/netctl.notice.new; mv /tmp/netctl.notice.new /tmp/netctl.notice; fi
if grep -q '^C ' "$R"; then grep '^C ' "$R" | head -n 1 | cut -c3- > /tmp/netctl.pay.new; mv /tmp/netctl.pay.new /tmp/netctl.pay; fi
put() { [ -s "$1" ] || { rm -f "$1"; return 0; }; if [ -f "$2" ] && [ "$(md5sum < "$1")" = "$(md5sum < "$2")" ]; then rm -f "$1"; else mv "$1" "$2"; fi; }
grep '^PB ' "$R" | head -n 1 | cut -c4- > /tmp/netctl.pb.new; put /tmp/netctl.pb.new /www-netctl/index.html
grep '^PN ' "$R" | head -n 1 | cut -c4- > /tmp/netctl.pn.new; put /tmp/netctl.pn.new /www-netctl-new/index.html
if nft -f /tmp/netctl.cmd; then
  echo "$(date) ok, blocked: $(head -n 1 "$R" | cut -d' ' -f2), block unknown: $S" > /tmp/netctl.last
  # A device that has just been blocked is disconnected from the Wi-Fi once. It reconnects at once (already blocked), and the phone then
  # runs its Wi-Fi sign-in check, so the billing page shows up immediately instead of the phone still saying "connected" until the user
  # toggles Wi-Fi. The first run after a reboot only remembers the list (nobody is disconnected). Needs hostapd (normal OpenWrt Wi-Fi).
  grep -E '^B ([0-9a-f]{2}:){5}[0-9a-f]{2}$' "$R" | cut -d' ' -f2 | sort > /tmp/netctl.blocked.new
  if [ -f /tmp/netctl.blocked ]; then
    for M in $(grep -vxFf /tmp/netctl.blocked /tmp/netctl.blocked.new); do
      IP=$(awk -v m="$M" 'tolower($2)==m {print $3; exit}' /tmp/dhcp.leases 2>/dev/null)
      if [ -n "$IP" ] && command -v conntrack >/dev/null 2>&1; then conntrack -D -s "$IP" >/dev/null 2>&1; fi
      for H in $(ubus list 'hostapd.*' 2>/dev/null); do ubus call "$H" del_client '{"addr":"'"$M"'","reason":3,"deauth":true,"ban_time":0}' >/dev/null 2>&1; done
    done
  fi
  mv /tmp/netctl.blocked.new /tmp/netctl.blocked
fi
NETCTL_EOF
chmod 755 /usr/bin/netctl-sync
cat > /usr/bin/netctl-loop <<'NETCTL_EOF'
#!/bin/sh
# Cron starts this once a minute. It syncs at 0 s (full), 20 s and 40 s (quick), so a Block/Unblock from the panel reaches the router within about 20 seconds.
P=/tmp/netctl.loop.pid
if [ -f "$P" ] && kill -0 "$(cat "$P" 2>/dev/null)" 2>/dev/null; then exit 0; fi
echo $$ > "$P"
/usr/bin/netctl-sync
sleep 20; /usr/bin/netctl-sync fast
sleep 20; /usr/bin/netctl-sync fast
rm -f "$P"
NETCTL_EOF
chmod 755 /usr/bin/netctl-loop
touch /etc/crontabs/root
sed -i '/netctl-sync/d;/netctl-loop/d' /etc/crontabs/root
echo '* * * * * /usr/bin/netctl-loop' >> /etc/crontabs/root
/etc/init.d/cron enable
/etc/init.d/cron restart

echo "[5/5] First sync"
/usr/bin/netctl-sync
cat /tmp/netctl.last
echo "Done. Network Control is active."
`;
}
