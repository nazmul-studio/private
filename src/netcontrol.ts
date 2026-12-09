// Network Control: customers, monthly billing and the router's blocked-MAC list.
// handleNet()       /api/net/*          owner panel, mounted from entry.ts after gate() (session + Origin + CSRF).
// handleNetRouter() /api/net/router/*   called by the OpenWrt router itself with its router key (no browser session).
// The router sits behind CGNAT, so the Worker never connects to it: the router pulls the list every minute and pushes its DHCP leases.
import { hmacHex, rand, sha256, same } from "./crypto";
import { customerStatus, requiredMonth, dhakaNow, addMonths, monthDiff, validCustomer, parseLeases, cleanText, escHtml, normMac } from "./netpolicy.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
type Cust = { id: number; name: string; phone: string | null; package: string | null; fee: number; paid_through: string; enabled: number; manual_block: number; note: string | null; created_at: number; updated_at: number };
type Settings = { due_day: number; title: string; message: string; pay_info: string };
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const T = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const text = (d: string, status = 200) => new Response(d, { status, headers: T });
const ipHash = async (env: Env, req: Request) => (await hmacHex(env.AUDIT_SALT || env.SETUP_TOKEN || "private-vault", req.headers.get("CF-Connecting-IP") ?? "")).slice(0, 16);
const hit = async (env: Env, name: string, limit: number, win: number) => ((await (await env.SECURITY.get(env.SECURITY.idFromName(name)).fetch(`https://do/hit?limit=${limit}&win=${win}`, { method: "POST" })).json()) as { ok: boolean }).ok;
const settings = async (env: Env): Promise<Settings> => ((await env.DB.prepare("SELECT due_day, title, message, pay_info FROM net_settings WHERE id=1").first()) as Settings | null) ?? { due_day: 10, title: "আপনার প্যাকেজের মেয়াদ শেষ", message: "ইন্টারনেট আবার চালু করতে বিল পরিশোধ করুন।", pay_info: "" };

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
];
let schemaOk = false;
async function ensureSchema(env: Env) {
  if (schemaOk) return;
  try { await env.DB.prepare("SELECT 1 FROM net_audit LIMIT 1").first(); schemaOk = true; return; } catch { /* tables missing */ }
  await env.DB.batch(SCHEMA.map((q) => env.DB.prepare(q)));
  schemaOk = true;
}

// Every MAC that must not get internet right now.
async function blockedMacs(env: Env, now: number, dueDay: number): Promise<string[]> {
  const req = requiredMonth(now, dueDay);
  const { results } = await env.DB.prepare("SELECT d.mac FROM net_devices d JOIN net_customers c ON c.id=d.customer_id WHERE c.enabled=0 OR c.manual_block=1 OR c.paid_through<? ORDER BY d.mac").bind(req).all();
  return (results as { mac: string }[]).map((r) => r.mac);
}

export async function handleNet(req: Request, env: Env, a: { sh: string }): Promise<Response> {
  const url = new URL(req.url), p = url.pathname, m = req.method, now = Date.now(), ipH = await ipHash(env, req);
  await ensureSchema(env);
  if (Number(req.headers.get("content-length") ?? 0) > 16384) return json({ error: "too_large" }, 413);
  if (!(await hit(env, `rl:net:${ipH}`, 300, 600e3))) return json({ error: "rate_limited" }, 429);
  const body = async () => ((await req.json().catch(() => ({}))) ?? {}) as Record<string, any>;
  const bad = (field: string) => json({ error: "invalid", field }, 400);
  const audit = (action: string, target: string | null = null) => env.DB.prepare("INSERT INTO net_audit(at,action,target,session,ip_hash) VALUES(?,?,?,?,?)").bind(now, action, target, a.sh.slice(0, 12), ipH);

  if (p === "/api/net/state" && m === "GET") {
    const s = await settings(env);
    const [cs, ds, seen, router, pays] = await Promise.all([
      env.DB.prepare("SELECT * FROM net_customers ORDER BY name COLLATE NOCASE").all(),
      env.DB.prepare("SELECT mac, customer_id, label FROM net_devices").all(),
      env.DB.prepare("SELECT mac, ip, host, last_seen FROM net_seen WHERE last_seen>? ORDER BY last_seen DESC LIMIT 200").bind(now - 30 * 86400e3).all(),
      env.DB.prepare("SELECT token_hint, created_at, last_sync, last_count FROM net_router WHERE id=1").first(),
      env.DB.prepare("SELECT COALESCE(SUM(amount),0) total, COUNT(*) n FROM net_payments WHERE at>=?").bind(Date.parse(dhakaNow(now).ym + "-01T00:00:00+06:00")).first(),
    ]);
    const devs = new Map<number, { mac: string; label: string | null }[]>();
    for (const d of ds.results as { mac: string; customer_id: number; label: string | null }[]) { const l = devs.get(d.customer_id) ?? []; l.push({ mac: d.mac, label: d.label }); devs.set(d.customer_id, l); }
    const customers = (cs.results as Cust[]).map((c) => ({ ...c, devices: devs.get(c.id) ?? [], ...customerStatus(c, now, s.due_day) }));
    const owner = new Map<string, string>(); for (const c of customers) for (const d of c.devices) owner.set(d.mac, c.name);
    return json({ ok: true, now: { ...dhakaNow(now), required: requiredMonth(now, s.due_day) }, settings: s, router: router ?? null, month: pays, customers, seen: (seen.results as { mac: string }[]).map((x) => ({ ...x, owner: owner.get(x.mac) ?? null })) });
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

  const cm = /^\/api\/net\/customers\/(\d{1,9})(\/pay)?$/.exec(p);
  if (cm) {
    const id = Number(cm[1]), c = (await env.DB.prepare("SELECT * FROM net_customers WHERE id=?").bind(id).first()) as Cust | null;
    if (!c) return json({ error: "not_found" }, 404);
    if (cm[2] && m === "POST") { // record a cash payment: extends paid_through by N months
      const b = await body(), months = Number(b.months ?? 1), amount = b.amount === undefined || b.amount === "" ? c.fee * months : Number(b.amount);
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
      await env.DB.batch([env.DB.prepare("DELETE FROM net_devices WHERE customer_id=?").bind(id), env.DB.prepare("DELETE FROM net_customers WHERE id=?").bind(id), audit("customer_delete", String(id))]);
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
    await env.DB.batch([env.DB.prepare("UPDATE net_settings SET due_day=?, title=?, message=?, pay_info=?, updated_at=? WHERE id=1").bind(due, title, message, pay, now), audit("settings")]);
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
  await ensureSchema(env);
  if (!(await routerAuth(req, env))) return text("ERR bad_key\n", 403);

  // Called every minute by /usr/bin/netctl-sync. Body = /tmp/dhcp.leases. Answer = "OK <n>" then one blocked MAC per line.
  if (p === "/api/net/router/sync" && m === "POST") {
    if (Number(req.headers.get("content-length") ?? 0) > 65536) return text("ERR too_large\n", 413);
    const leases = parseLeases(await req.text().catch(() => ""));
    const s = await settings(env), macs = await blockedMacs(env, now, s.due_day);
    await env.DB.batch([
      ...leases.map((l) => env.DB.prepare("INSERT INTO net_seen(mac,ip,host,last_seen) VALUES(?,?,?,?) ON CONFLICT(mac) DO UPDATE SET ip=excluded.ip, host=CASE WHEN excluded.host<>'' THEN excluded.host ELSE net_seen.host END, last_seen=excluded.last_seen").bind(l.mac, l.ip, l.host, now)),
      env.DB.prepare("UPDATE net_router SET last_sync=?, last_count=? WHERE id=1").bind(now, macs.length),
    ]);
    return text(`OK ${macs.length}\n${macs.map((x) => x + "\n").join("")}`);
  }

  // One-time installer: wget -qO- "<origin>/api/net/router/install?k=<key>" | sh
  if (p === "/api/net/router/install" && m === "GET") return text(installScript(url.origin, url.searchParams.get("k")!, await settings(env)));
  return text("ERR not_found\n", 404);
}

function portalPage(s: Settings): string {
  const pay = s.pay_info ? `<div class="pay">${escHtml(s.pay_info)}</div>` : "";
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(s.title)}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0b0c;color:#fff;font-family:system-ui,sans-serif}.c{max-width:420px;margin:24px;padding:28px;border:1px solid rgba(255,255,255,.16);border-radius:18px;background:rgba(255,255,255,.06);text-align:center}h1{font-size:22px;margin:12px 0}p{line-height:1.6;color:rgba(255,255,255,.75)}.pay{margin-top:16px;padding:12px;border-radius:12px;background:rgba(255,255,255,.1);font-size:16px;font-weight:600;white-space:pre-line}.i{font-size:44px}</style></head>
<body><div class="c"><div class="i">&#9888;&#65039;</div><h1>${escHtml(s.title)}</h1><p>${escHtml(s.message)}</p>${pay}</div></body></html>
`;
}

function installScript(origin: string, key: string, s: Settings): string {
  const page = portalPage(s).replace(/NETCTL_EOF/g, "");
  return `#!/bin/sh
# Network Control installer for OpenWrt (generated by your vault). Safe to run again: it replaces its own files only.
set -e
echo "[1/5] Saving router key"
mkdir -p /etc/netctl /www-netctl
cat > /etc/netctl/config <<'NETCTL_EOF'
URL='${origin}'
KEY='${key}'
NETCTL_EOF
chmod 600 /etc/netctl/config

echo "[2/5] Firewall rules (blocked MACs: no internet, web traffic goes to the notice page)"
cat > /etc/netctl/netctl.nft <<'NETCTL_EOF'
table inet netctl {
  set blocked { type ether_addr; }
  chain fwd {
    type filter hook forward priority -5; policy accept;
    ether saddr @blocked drop
  }
  chain pre {
    type nat hook prerouting priority -105; policy accept;
    ether saddr @blocked udp dport 53 redirect to :53
    ether saddr @blocked tcp dport 53 redirect to :53
    ether saddr @blocked tcp dport 80 redirect to :8081
  }
}
NETCTL_EOF

echo "[3/5] Notice page on port 8081"
cat > /www-netctl/index.html <<'NETCTL_EOF'
${page}NETCTL_EOF
uci -q delete uhttpd.netctl || true
uci set uhttpd.netctl=uhttpd
uci add_list uhttpd.netctl.listen_http='0.0.0.0:8081'
uci set uhttpd.netctl.home='/www-netctl'
uci set uhttpd.netctl.error_page='/index.html'
uci set uhttpd.netctl.no_dirlists='1'
uci commit uhttpd
/etc/init.d/uhttpd restart

echo "[4/5] Sync script (runs every minute)"
cat > /usr/bin/netctl-sync <<'NETCTL_EOF'
#!/bin/sh
# Pulls the blocked-MAC list from the vault and sends the DHCP leases. If the vault cannot be reached the last list stays in force.
. /etc/netctl/config
nft list table inet netctl >/dev/null 2>&1 || nft -f /etc/netctl/netctl.nft
L=/tmp/dhcp.leases; [ -f "$L" ] || : > "$L"
R=/tmp/netctl.resp
rm -f "$R"
wget -q -T 25 -O "$R" --post-file="$L" "$URL/api/net/router/sync?k=$KEY" || { echo "$(date) unreachable" > /tmp/netctl.last; exit 0; }
[ "$(head -n 1 "$R" | cut -d' ' -f1)" = "OK" ] || { echo "$(date) bad answer: $(head -n 1 "$R")" > /tmp/netctl.last; exit 0; }
M=$(tail -n +2 "$R" | grep -E '^([0-9a-f]{2}:){5}[0-9a-f]{2}$' | tr '\\n' ',' | sed 's/,$//')
{ echo "flush set inet netctl blocked"; if [ -n "$M" ]; then echo "add element inet netctl blocked { $M }"; fi; } > /tmp/netctl.cmd
nft -f /tmp/netctl.cmd && echo "$(date) ok, blocked: $(head -n 1 "$R" | cut -d' ' -f2)" > /tmp/netctl.last
NETCTL_EOF
chmod 755 /usr/bin/netctl-sync
touch /etc/crontabs/root
grep -q netctl-sync /etc/crontabs/root || echo '* * * * * /usr/bin/netctl-sync' >> /etc/crontabs/root
/etc/init.d/cron enable
/etc/init.d/cron restart

echo "[5/5] First sync"
/usr/bin/netctl-sync
cat /tmp/netctl.last
echo "Done. Network Control is active."
`;
}
