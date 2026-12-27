// Offline page: shown by the router (captive portal) only while its internet line is down.
// The text is edited at /offline-edit.html, reaches the router with the normal sync ("PO <html>" line) and is kept on its flash.
// netcontrol.ts is not changed: withOffline() adds to the router's install script and sync answer.
import { cleanText, escHtml } from "./netpolicy.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Env = any;
type Off = { title: string; message: string; note: string };
const DEF: Off = { title: "নেটওয়ার্ক সংযোগ সাময়িকভাবে বন্ধ", message: "চিন্তার কোনো কারণ নেই, কিছুক্ষণ পর স্বয়ংক্রিয়ভাবে চালু হয়ে যাবে।", note: "" };
const H = { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: H });
const table = (env: Env) => env.DB.prepare("CREATE TABLE IF NOT EXISTS net_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)").run();

async function read(env: Env): Promise<Off> {
  await table(env);
  const o: Off = { ...DEF };
  const { results } = await env.DB.prepare("SELECT k, v FROM net_kv WHERE k IN ('off_title','off_message','off_note')").all();
  for (const r of results as { k: string; v: string }[]) o[r.k.slice(4) as keyof Off] = r.v;
  return o;
}

// Owner API. entry.ts calls this only after gate() (session + Origin + CSRF).
export async function handleOffline(req: Request, env: Env): Promise<Response> {
  const p = new URL(req.url).pathname, m = req.method;
  if (p === "/api/net/offline/preview" && m === "GET")
    return new Response(page(await read(env)), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" } });
  if (p === "/api/net/offline" && m === "GET") return json({ ok: true, ...(await read(env)) });
  if (p === "/api/net/offline" && m === "PUT") {
    if (Number(req.headers.get("content-length") ?? 0) > 4096) return json({ error: "too_large" }, 413);
    const b = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
    const title = cleanText(b.title, 80), message = cleanText(b.message, 400), note = cleanText(b.note, 200);
    if (!title) return json({ error: "invalid", field: "title" }, 400);
    if (!message) return json({ error: "invalid", field: "message" }, 400);
    await table(env);
    const set = (k: string, v: string) => env.DB.prepare("INSERT INTO net_kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v);
    await env.DB.batch([set("off_title", title), set("off_message", message), set("off_note", note)]);
    return json({ ok: true });
  }
  return json({ error: "not_found" }, 404);
}

// Adds the offline page to the router's answers. res is already authenticated by handleNetRouter().
export async function withOffline(req: Request, env: Env, res: Response): Promise<Response> {
  const p = new URL(req.url).pathname;
  if (!res.ok || (p !== "/api/net/router/sync" && p !== "/api/net/router/install")) return res;
  const body = await res.text();
  let extra = "";
  try {
    const html = page(await read(env)).replace(/[\r\n]+/g, "").replace(/NETCTL_/g, "");
    if (p === "/api/net/router/install") extra = installPart(html);
    else if (body.startsWith("OK")) extra = `PO ${html}\n`;
  } catch (e) { console.error("net_offline_failed", (e as Error).message); } // never break blocking
  return new Response(body + extra, { status: res.status, headers: res.headers });
}

// Self-contained page (no internet needed). The router stores it as one line, so every script statement ends with ; and there are no // comments.
function page(o: Off): string {
  // Small static page. The old animated design below is unused.
  return `<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="45"><title>${escHtml(o.title)}</title><body style="font-family:sans-serif;text-align:center;padding:40px 20px;background:#04121f;color:#e6fbff"><h1 style="font-size:20px">${escHtml(o.title)}</h1><p>${escHtml(o.message)}</p><p>${escHtml(o.note)}</p></body></html>`;
  return `<!doctype html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(o.title)}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 20%,#0b2545,#020611 70%);color:#e6fbff;font-family:system-ui,sans-serif;overflow-x:hidden}
canvas{position:fixed;top:0;left:0;width:100%;height:100%;opacity:.35}
.card{position:relative;margin:20px;padding:24px 20px;width:100%;max-width:420px;text-align:center;border:1px solid rgba(34,211,238,.45);border-radius:20px;background:rgba(4,18,36,.78);box-shadow:0 0 30px rgba(34,211,238,.25),inset 0 0 30px rgba(139,92,246,.15)}
svg{width:100%;max-width:320px;filter:drop-shadow(0 0 6px #22d3ee)}
.ring{transform-origin:160px 90px;animation:spin 9s linear infinite}
.ring2{transform-origin:160px 90px;animation:spin 6s linear infinite reverse}
.flow{stroke-dasharray:6 8;animation:flow 1s linear infinite}
.broken{stroke:#fb7185;stroke-dasharray:4 7;animation:blink 1.2s ease-in-out infinite}
.scan{height:3px;margin:14px 0 4px;border-radius:3px;background:rgba(34,211,238,.15);overflow:hidden}
.scan i{display:block;width:35%;height:100%;background:linear-gradient(90deg,transparent,#22d3ee,#a78bfa,transparent);animation:scan 1.8s ease-in-out infinite}
h1{font-size:21px;margin:14px 0 8px;color:#67e8f9;text-shadow:0 0 12px rgba(34,211,238,.7)}
p{line-height:1.7;margin:8px 0;color:#cfeaf5}
.note{margin-top:14px;padding:10px;border:1px solid rgba(167,139,250,.4);border-radius:12px;white-space:pre-line}
.st{font-size:13px;color:#a78bfa}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes flow{to{stroke-dashoffset:-28}}
@keyframes blink{50%{opacity:.2}}
@keyframes scan{from{transform:translateX(-100%)}to{transform:translateX(290%)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head>
<body><canvas id="c"></canvas><div class="card">
<svg viewBox="0 0 320 180" fill="none" stroke="#22d3ee" stroke-width="2" aria-hidden="true">
<circle class="ring" cx="160" cy="90" r="52" stroke-dasharray="60 20 8 20" opacity=".8"/>
<circle class="ring2" cx="160" cy="90" r="66" stroke="#a78bfa" stroke-dasharray="3 11"/>
<ellipse cx="160" cy="164" rx="70" ry="9" opacity=".4"/>
<rect x="135" y="88" width="50" height="20" rx="5"/><path d="M146 88V68M174 88V68"/><circle cx="146" cy="98" r="2"/><circle cx="156" cy="98" r="2"/>
<path class="flow" d="M52 100H135"/><rect x="26" y="84" width="22" height="34" rx="4"/>
<path class="broken" d="M185 98H262"/><circle cx="284" cy="98" r="18"/><path d="M266 98h36M284 80c-12 10-12 26 0 36M284 80c12 10 12 26 0 36"/>
</svg>
<div class="scan"><i></i></div><div class="st">নেটওয়ার্ক লাইন ঠিক করা হচ্ছে…</div>
<h1>${escHtml(o.title)}</h1><p>${escHtml(o.message)}</p>${o.note ? `<p class="note">${escHtml(o.note)}</p>` : ""}
</div>
<script>
(function(){
if(window.matchMedia&&window.matchMedia("(prefers-reduced-motion:reduce)").matches){return;}
var c=document.getElementById("c"),x=c.getContext("2d"),d=[];
function size(){c.width=window.innerWidth;c.height=window.innerHeight;d=[];for(var i=0;i<c.width/16;i++){d.push(Math.random()*c.height/16);}}
size();window.addEventListener("resize",size);
setInterval(function(){x.fillStyle="rgba(2,6,17,.18)";x.fillRect(0,0,c.width,c.height);x.fillStyle="#22d3ee";x.font="14px monospace";for(var i=0;i<d.length;i++){x.fillText(Math.random()<.5?"0":"1",i*16,d[i]*16);d[i]=d[i]*16>c.height&&Math.random()>.96?0:d[i]+1;}},80);
})();
setTimeout(function(){location.reload();},45000);
</script></body></html>`;
}

// Appended to the installer. A separate script and nft table, so the billing/blocking setup stays as it is.
// Rules for this script (all learned from real bugs): nft chain names must not be nft keywords ("fwd" is one, "pre" is avoided too);
// the DNS override is committed with uci (dnsmasq does not see uncommitted changes) and removed again at start, so a power cut while
// offline can never leave the network without DNS; ping alone is not trusted (ISPs filter ICMP), a vault sync in the last 50 s also proves the line is up.
// Errors: /tmp/netctl.offline.log. State: /tmp/netctl.offline exists while the offline page is active.
function installPart(html: string): string {
  return `
echo "[offline] Offline page on port 8083"
mkdir -p /www-netctl-off
cat > /www-netctl-off/index.html <<'NETCTL_OFF_PAGE'
${html}
NETCTL_OFF_PAGE
uci -q delete uhttpd.netctloff || true
uci set uhttpd.netctloff=uhttpd
uci add_list uhttpd.netctloff.listen_http='0.0.0.0:8083'
uci set uhttpd.netctloff.home='/www-netctl-off'
uci set uhttpd.netctloff.error_page='/index.html'
uci set uhttpd.netctloff.no_dirlists='1'
uci commit uhttpd
/etc/init.d/uhttpd restart
cat > /usr/bin/netctl-offline <<'NETCTL_OFF_SH'
#!/bin/sh
# Runs all the time. 3 failed checks (about 30 s) = line down: every name resolves to a dummy address and web requests show the offline page.
# The first successful check removes it again. Billing pages are not shown while offline.
P=/tmp/netctl.offline.pid
if [ -f $P ] && kill -0 "$(cat $P)" 2>/dev/null; then exit 0; fi
echo $$ > $P
STATE=/tmp/netctl.offline
LOG=/tmp/netctl.offline.log
DNSV='/#/10.255.255.1'
ping_ok() {
  ping -c1 -W2 1.1.1.1 >/dev/null 2>&1 || ping -c1 -W2 8.8.8.8 >/dev/null 2>&1 || ping -c1 -W2 9.9.9.9 >/dev/null 2>&1
}
# The vault answered a sync in the last 50 s, so the line is certainly up (works even if the ISP filters ping). Only used while not offline:
# in offline mode names resolve to the dummy address, so a sync cannot succeed.
synced() {
  [ ! -f $STATE ] || return 1
  grep -q ' ok,' /tmp/netctl.last 2>/dev/null || return 1
  LS=$(date -r /tmp/netctl.last +%s 2>/dev/null) || return 1
  [ $(( $(date +%s) - LS )) -lt 50 ]
}
online() { ping_ok || synced; }
# Disconnect Wi-Fi devices once, so each phone runs its sign-in check again.
kick() {
  for M in $(awk '{print $2}' /tmp/dhcp.leases 2>/dev/null); do
    for H in $(ubus list 'hostapd.*' 2>/dev/null); do ubus call "$H" del_client '{"addr":"'"$M"'","reason":3,"deauth":true,"ban_time":0}' >/dev/null 2>&1; done
  done
}
dns_on() {
  uci -q del_list "dhcp.@dnsmasq[0].address=$DNSV" 2>/dev/null
  uci add_list "dhcp.@dnsmasq[0].address=$DNSV" && uci commit dhcp
  /etc/init.d/dnsmasq restart >/dev/null 2>&1
}
dns_off() {
  uci -q del_list "dhcp.@dnsmasq[0].address=$DNSV" 2>/dev/null
  uci commit dhcp
  /etc/init.d/dnsmasq restart >/dev/null 2>&1
}
go_off() {
  [ -f $STATE ] && return 0
  nft delete table inet netctl_off 2>/dev/null
  if ! nft -f - 2>>$LOG <<'NFT'
table inet netctl_off {
  chain offline_pre {
    type nat hook prerouting priority -110; policy accept;
    fib daddr type local accept
    iifname "br-lan" udp dport 53 redirect to :53
    iifname "br-lan" tcp dport 53 redirect to :53
    iifname "br-lan" tcp dport 80 redirect to :8083
  }
}
NFT
  then echo "$(date) nft refused the offline rules" >> $LOG; return 1; fi
  dns_on
  touch $STATE
  echo "$(date) offline page ON" >> $LOG
  kick
}
go_on() {
  [ -f $STATE ] || return 0
  nft delete table inet netctl_off 2>/dev/null
  dns_off
  rm -f $STATE
  echo "$(date) offline page OFF" >> $LOG
  kick
}
# New text from the panel arrives in the sync answer; flash is written only when it changed.
save_page() {
  grep '^PO ' /tmp/netctl.resp 2>/dev/null | head -n 1 | cut -c4- > /tmp/netctl.po
  grep -q '</html>$' /tmp/netctl.po || return 0
  [ "$(md5sum < /tmp/netctl.po)" = "$(cat /www-netctl-off/index.html 2>/dev/null | md5sum)" ] || cp /tmp/netctl.po /www-netctl-off/index.html
}
# Start-up clean-up: a power cut while offline must not leave the dummy DNS in the saved config.
nft delete table inet netctl_off 2>/dev/null
if uci -q get 'dhcp.@dnsmasq[0].address' 2>/dev/null | grep -q '10.255.255.1'; then dns_off; fi
rm -f $STATE
N=0
while true; do
  save_page
  if online; then N=0; go_on; else N=$((N+1)); [ $N -ge 3 ] && go_off; fi
  sleep 8
done
NETCTL_OFF_SH
chmod 755 /usr/bin/netctl-offline
if [ -f /tmp/netctl.offline.pid ]; then kill "$(cat /tmp/netctl.offline.pid)" 2>/dev/null || true; rm -f /tmp/netctl.offline.pid; fi
sed -i '/netctl-offline/d' /etc/crontabs/root
echo '* * * * * /usr/bin/netctl-offline >/dev/null 2>&1' >> /etc/crontabs/root
/etc/init.d/cron restart
echo "Offline page is active."
`;
}
