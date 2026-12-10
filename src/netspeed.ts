// Per-device speed limit (nftables policing on the router) and exact end time. Page: /limits.html
// Exact end time is stored as a NEGATIVE extend_until (see customerStatus in netpolicy.js); a payment that changes paid_through clears it.
type Env = any;
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const table = (env: Env) => env.DB.prepare("CREATE TABLE IF NOT EXISTS net_speed (customer_id INTEGER PRIMARY KEY, down REAL NOT NULL, up REAL NOT NULL)").run();

// Owner API, called only after gate().
export async function handleLimits(req: Request, env: Env): Promise<Response> {
  const p = new URL(req.url).pathname, m = req.method;
  await table(env);
  if (p === "/api/net/limits" && m === "GET") return json({ ok: true, speeds: (await env.DB.prepare("SELECT customer_id, down, up FROM net_speed").all()).results });
  const x = /^\/api\/net\/limits\/(\d{1,9})$/.exec(p);
  if (!x || m !== "PUT") return json({ error: "not_found" }, 404);
  const id = Number(x[1]), b = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
  if (!(await env.DB.prepare("SELECT 1 FROM net_customers WHERE id=?").bind(id).first())) return json({ error: "not_found" }, 404);
  const down = Number(b.down || 0), up = Number(b.up || 0), hours = Number(b.hours || 0);
  if (!(down >= 0 && down <= 1000 && up >= 0 && up <= 1000)) return json({ error: "invalid speed" }, 400);
  if (!(hours >= 0 && hours <= 9600)) return json({ error: "invalid time" }, 400);
  await env.DB.prepare("INSERT INTO net_speed(customer_id,down,up) VALUES(?,?,?) ON CONFLICT(customer_id) DO UPDATE SET down=excluded.down, up=excluded.up").bind(id, down, up).run();
  if (hours > 0 || b.clear === true) {
    await env.DB.prepare("CREATE TRIGGER IF NOT EXISTS net_pay_clears_end AFTER UPDATE OF paid_through ON net_customers WHEN NEW.paid_through <> OLD.paid_through AND NEW.extend_until < 0 BEGIN UPDATE net_customers SET extend_until=NULL WHERE id=NEW.id; END").run();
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
    }
  } catch (e) { console.error("net_speed_failed", (e as Error).message); }
  return new Response(body + extra, { status: res.status, headers: res.headers });
}

const INSTALL = `
echo "[speed] Speed limiter"
# Offloaded connections skip the firewall, so limits would not apply.
uci set firewall.@defaults[0].flow_offloading='0'
uci set firewall.@defaults[0].flow_offloading_hw='0'
uci commit firewall
/etc/init.d/firewall restart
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
    [ "$(md5sum < /tmp/netctl.speed.new)" = "$(md5sum < $S 2>/dev/null)" ] || { cp /tmp/netctl.speed.new $S; rm -f /tmp/netctl.speed.ok; }
  fi
  nft list table inet netctl_speed >/dev/null 2>&1 || rm -f /tmp/netctl.speed.ok
  if [ ! -f /tmp/netctl.speed.ok ]; then
    {
      echo 'table inet netctl_speed'
      echo 'delete table inet netctl_speed'
      echo 'table inet netctl_speed {'
      echo ' chain fwd {'
      echo '  type filter hook forward priority -10; policy accept;'
      N=1852014592
      [ -f $S ] && while read -r T MAC D U; do
        N=$((N+1))
        echo "  iifname br-lan ether saddr $MAC ct mark set $N"
        [ "$U" -gt 0 ] && echo "  iifname br-lan ether saddr $MAC limit rate over $U kbytes/second burst $((U/4+64)) kbytes drop"
        [ "$D" -gt 0 ] && echo "  oifname br-lan ct mark $N limit rate over $D kbytes/second burst $((D/4+64)) kbytes drop"
      done < $S
      echo ' }'
      echo '}'
    } > /tmp/netctl.speed.nft
    nft -f /tmp/netctl.speed.nft && touch /tmp/netctl.speed.ok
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
