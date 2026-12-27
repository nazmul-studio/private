// Per-device speed limit (nftables policing on the router) and exact end time. Both are edited in the Network Control panel
// (customer form: Download / Upload Mbps and "Net on until"; card button "Set time"). The old page /limits.html still works.
// Exact end time is stored as a NEGATIVE extend_until (see customerStatus in netpolicy.js); a recorded payment clears it.
import { customerStatus } from "./netpolicy.js";
import { shiftEnd, validEnd } from "./endtime.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const table = (env: Env) => env.DB.prepare("CREATE TABLE IF NOT EXISTS net_speed (customer_id INTEGER PRIMARY KEY, down REAL NOT NULL, up REAL NOT NULL)").run();
// Tied to payments, not to paid_through: editing a customer's "Paid through" month must not silently drop the end time.
// The older trigger (net_pay_clears_end, on paid_through) is removed.
const trigger = (env: Env) => env.DB.batch([
  env.DB.prepare("DROP TRIGGER IF EXISTS net_pay_clears_end"),
  env.DB.prepare("CREATE TRIGGER IF NOT EXISTS net_payment_clears_end AFTER INSERT ON net_payments BEGIN UPDATE net_customers SET extend_until=NULL WHERE id=NEW.customer_id AND extend_until < 0; END"),
]);
const dueDay = async (env: Env) => ((await env.DB.prepare("SELECT due_day FROM net_settings WHERE id=1").first()) as { due_day: number } | null)?.due_day ?? 10;

// Owner API, called only after gate().
export async function handleLimits(req: Request, env: Env): Promise<Response> {
  const p = new URL(req.url).pathname, m = req.method;
  await table(env);
  if (p === "/api/net/limits" && m === "GET") {
    // The panel calls this on every load, so an older database gets the new trigger without a migration.
    await trigger(env).catch((e: Error) => console.error("net_trigger_failed", e.message));
    return json({ ok: true, speeds: (await env.DB.prepare("SELECT customer_id, down, up FROM net_speed").all()).results });
  }
  const body = async () => ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;

  // Exact end time: { at: ms } sets it, { add: minutes } moves it (+ or -), { clear: true } goes back to the monthly billing rule.
  // A moment in the past turns the net off within about 20 seconds. Any extra time given before is replaced.
  const t = /^\/api\/net\/limits\/(\d{1,9})\/time$/.exec(p);
  if (t && m === "POST") {
    const id = Number(t[1]), c = (await env.DB.prepare("SELECT * FROM net_customers WHERE id=?").bind(id).first()) as Record<string, unknown> | null;
    if (!c) return json({ error: "not_found" }, 404);
    const b = await body(), now = Date.now(), due = await dueDay(env);
    let end: number | null;
    if (b.clear === true) end = null;
    else if (b.at !== undefined) { end = Math.round(Number(b.at)); if (!validEnd(end)) return json({ error: "invalid", field: "at" }, 400); }
    else {
      const mins = Number(b.add);
      if (!Number.isInteger(mins) || mins === 0 || Math.abs(mins) > 366 * 1440) return json({ error: "invalid", field: "add" }, 400);
      end = shiftEnd(customerStatus(c, now, due).off_at, now, mins);
      if (end === null) return json({ error: "invalid", field: "add" }, 400);
    }
    await trigger(env);
    const raw = end === null ? null : -end;
    await env.DB.prepare("UPDATE net_customers SET extend_until=?, updated_at=? WHERE id=?").bind(raw, now, id).run();
    return json({ ok: true, ...customerStatus({ ...c, extend_until: raw }, now, due) });
  }

  const x = /^\/api\/net\/limits\/(\d{1,9})$/.exec(p);
  if (!x || m !== "PUT") return json({ error: "not_found" }, 404);
  const id = Number(x[1]), b = await body();
  if (!(await env.DB.prepare("SELECT 1 FROM net_customers WHERE id=?").bind(id).first())) return json({ error: "not_found" }, 404);
  const down = Number(b.down || 0), up = Number(b.up || 0), hours = Number(b.hours || 0);
  if (!(down >= 0 && down <= 1000 && up >= 0 && up <= 1000)) return json({ error: "invalid", field: "speed" }, 400);
  if (!(hours >= 0 && hours <= 9600)) return json({ error: "invalid", field: "hours" }, 400);
  await env.DB.prepare("INSERT INTO net_speed(customer_id,down,up) VALUES(?,?,?) ON CONFLICT(customer_id) DO UPDATE SET down=excluded.down, up=excluded.up").bind(id, down, up).run();
  if (hours > 0 || b.clear === true) { // kept for /limits.html: "hours from now"
    await trigger(env);
    const end = b.clear === true ? null : -Math.round(Date.now() + hours * 3600e3);
    await env.DB.prepare("UPDATE net_customers SET extend_until=?, updated_at=? WHERE id=?").bind(end, Date.now(), id).run();
  }
  return json({ ok: true });
}

// Adds "S mac downKB upKB" lines to the sync answer and the limiter to the installer.
export async function withSpeed(req: Request, env: Env, res: Response): Promise<Response> {
  const p = new URL(req.url).pathname;
  if (!res.ok || (p !== "/api/net/router/sync" && p !== "/api/net/router/install")) return res;
  const body = await res.text();
  let extra = "";
  try {
    if (p === "/api/net/router/install") extra = INSTALL;
    else if (body.startsWith("OK")) {
      await table(env);
      const { results } = await env.DB.prepare("SELECT d.mac, s.down, s.up FROM net_speed s JOIN net_devices d ON d.customer_id=s.customer_id WHERE s.down>0 OR s.up>0 ORDER BY d.mac").all();
      const kb = (mbps: number) => (mbps > 0 ? Math.max(8, Math.round((mbps * 1e6) / 8 / 1024)) : 0);
      extra = (results as { mac: string; down: number; up: number }[]).map((r) => `S ${r.mac} ${kb(r.down)} ${kb(r.up)}\n`).join("") + "SEND\n";
      extra = "SEND\n"; // speed limits removed: an empty list makes the router drop its limits
    }
  } catch (e) { console.error("net_speed_failed", (e as Error).message); }
  return new Response(body + extra, { status: res.status, headers: res.headers });
}

// Router side. Rules live in their own nft table (netctl_speed). Chain names must not be nft keywords: "fwd" is one ("unexpected fwd"),
// which is why the chain is called spd_fwd. Limits are kept on flash (/etc/netctl/speed), so they survive a reboot and work without the vault.
// If nft refuses the rules, the reason is in /tmp/netctl.speed.err; /tmp/netctl.speed.last says what is applied.
const INSTALL = `
echo "[speed] Speed limiter"
# Offloaded connections skip the firewall, so limits would not apply. Changed (and the firewall restarted) only if it is on.
if [ "$(uci -q get 'firewall.@defaults[0].flow_offloading')" = "1" ] || [ "$(uci -q get 'firewall.@defaults[0].flow_offloading_hw')" = "1" ]; then
  uci set 'firewall.@defaults[0].flow_offloading=0'
  uci set 'firewall.@defaults[0].flow_offloading_hw=0'
  uci commit firewall
  /etc/init.d/firewall restart
fi
cat > /usr/bin/netctl-speed <<'NETCTL_SPEED'
#!/bin/sh
P=/tmp/netctl.speed.pid
if [ -f $P ] && kill -0 "$(cat $P)" 2>/dev/null; then exit 0; fi
echo $$ > $P
S=/etc/netctl/speed
rm -f /tmp/netctl.speed.ok
while true; do
  if grep -q '^SEND$' /tmp/netctl.resp 2>/dev/null; then
    grep -E '^S ([0-9a-f]{2}:){5}[0-9a-f]{2} [0-9]+ [0-9]+$' /tmp/netctl.resp > /tmp/netctl.speed.new
    [ "$(md5sum < /tmp/netctl.speed.new)" = "$(cat $S 2>/dev/null | md5sum)" ] || { cp /tmp/netctl.speed.new $S; rm -f /tmp/netctl.speed.ok; }
  fi
  nft list table inet netctl_speed >/dev/null 2>&1 || rm -f /tmp/netctl.speed.ok
  if [ ! -f /tmp/netctl.speed.ok ]; then
    {
      echo 'table inet netctl_speed'
      echo 'delete table inet netctl_speed'
      echo 'table inet netctl_speed {'
      echo ' chain spd_fwd {'
      echo '  type filter hook forward priority -10; policy accept;'
      N=1852014592
      [ -f $S ] && while read -r T MAC D U; do
        N=$((N+1))
        printf '  iifname "br-lan" ether saddr %s ct mark set %s\\n' "$MAC" "$N"
        [ "$U" -gt 0 ] && printf '  iifname "br-lan" ether saddr %s limit rate over %s kbytes/second burst %s kbytes drop\\n' "$MAC" "$U" "$((U/4+64))"
        [ "$D" -gt 0 ] && printf '  oifname "br-lan" ct mark %s limit rate over %s kbytes/second burst %s kbytes drop\\n' "$N" "$D" "$((D/4+64))"
      done < $S
      echo ' }'
      echo '}'
    } > /tmp/netctl.speed.nft
    if nft -f /tmp/netctl.speed.nft 2>/tmp/netctl.speed.err; then
      touch /tmp/netctl.speed.ok; rm -f /tmp/netctl.speed.err
      echo "$(date) applied, devices with a limit: $(grep -c . $S 2>/dev/null)" > /tmp/netctl.speed.last
    else
      echo "$(date) nft refused the rules, see /tmp/netctl.speed.err" > /tmp/netctl.speed.last
    fi
  fi
  sleep 10
done
NETCTL_SPEED
chmod 755 /usr/bin/netctl-speed
if [ -f /tmp/netctl.speed.pid ]; then kill "$(cat /tmp/netctl.speed.pid)" 2>/dev/null || true; rm -f /tmp/netctl.speed.pid; fi
sed -i '/netctl-speed/d' /etc/crontabs/root
echo '* * * * * /usr/bin/netctl-speed >/dev/null 2>&1' >> /etc/crontabs/root
/etc/init.d/cron restart
echo "Speed limiter is active."
`;
