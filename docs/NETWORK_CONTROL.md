# Network Control (home ISP billing + router blocking)

Sidebar → Wi‑Fi icon. The panel is in English: customers, their devices (MAC), monthly fee and "Mark paid" (cash received). On the due day (default the 10th, Bangladesh time) every customer who has not paid the current month is blocked automatically. Blocked phones get no internet; any web page they open shows a notice page served by the router. Only this customer-facing notice page is in Bangla (default title "আপনার প্যাকেজের মেয়াদ শেষ"); edit its text in Settings.

## How it works
- Router: Xiaomi Mi Router 4C on OpenWrt 23.05+. It is behind CGNAT, so the vault never connects to it.
- The router asks the vault three times a minute. `/usr/bin/netctl-loop` (started by cron every minute) runs `/usr/bin/netctl-sync` at 0 s (full sync: POSTs its DHCP leases to `/api/net/router/sync?k=<router key>`) and `netctl-sync fast` at 20 s and 40 s (quick poll, `&fast=1`: no leases, no database writes). Every answer is the list of blocked MACs, so **Block / Unblock and every time change in the panel reach the router within about 20 seconds** (always under a minute).
- The router puts them into an nftables set (`table inet netctl`): forwarding is dropped, DNS is answered by the router, port 80 is redirected to the notice page on port 8081 (uhttpd). Phones show "Sign in to Wi‑Fi network". HTTPS sites cannot be redirected; they just do not load. Other TCP connections of a blocked phone are refused immediately (nftables `reject with tcp reset`, with a plain `drop` fallback if the router cannot do it), so the phone's own internet check ends quickly and the sign-in prompt comes sooner.
- **Instant captive page:** a phone that is already connected thinks it still has internet, so it would not show the sign-in page by itself. When a device becomes blocked, the router disconnects it from the Wi‑Fi once (`ubus call hostapd.<wlan> del_client`, plus `conntrack -D` if installed). The phone reconnects at once, finds itself blocked, runs its Wi‑Fi sign-in check and shows the billing page. The first run after a router reboot only remembers the list and disconnects nobody.
- Whether the prompt opens by itself is still decided by the phone, not the router. iPhones and Windows open it on their own when they join. Many Android phones only show a "Sign in to Wi‑Fi network" notification (it opens automatically mainly when the user picks the network by hand), and the router cannot change that. Opening any `http://` page (for example `http://neverssl.com`) always shows the page.
- If the vault cannot be reached, the router keeps the last list (nobody gets unblocked or blocked by accident). The one exception is an end time that has passed: the vault sends every active device's end moment (`X <mac> <epoch>` lines, saved in `/tmp/netctl.exp`), and the router blocks the device itself at that second even when the vault is unreachable (only once the router clock is set, i.e. after 2023).
- The router key is generated in the panel (Router tab), shown once, and only its SHA-256 is stored (`net_router`). Generating a new key disables the old one.
- If a blocked phone still has internet: check that Wi‑Fi flow offloading is off (`uci get firewall.@defaults[0].flow_offloading` should print nothing or `0`). Offloaded flows skip the firewall hooks and can survive a block.

## Fixed end time per customer (set when adding, change any time)
Every customer follows one of two rules:
- **Monthly billing** (default): the net runs while the months are paid (see below).
- **Fixed end time** (`expire_at`): the net turns off at exactly that moment, whatever the months say. It also works for fee 0 customers, so a free trial is possible (for example "1 day").

How to use it:
- **When adding or editing a customer:** field "Net on until" (Bangladesh time) with a quick picker (1 hour, 1 day, 7 days, 30 days, 1 month, counted from now). Empty = monthly billing.
- **"Set time" button on the customer card:** +1 hour / +1 day / +7 days / +30 days, -1 hour / -1 day / -7 days / -30 days, or an exact date and time. Adding counts from the current end time (or from now if the net is already off); reducing counts from the current end time. Choosing a moment in the past turns the net off within about 20 seconds (the panel asks first). Setting an exact time replaces any extra time. "Back to monthly billing" removes the fixed time.
- **Mark paid** on a fixed-time customer moves the end time N months further (from the current end, or from now if it has passed).
- **Extend time** (extra days without payment) also works on fixed-time customers and keeps the bill due.
- The bill page shows the fixed moment exactly ("... পর্যন্ত চালু"); the monthly rule shows the last minute (11:59 PM). A fee 0 customer whose fixed time has passed sees "আপনার সংযোগ বন্ধ রাখা হয়েছে" (no bill amount).
- `expire_at` is added to `net_customers` automatically on first use; no migration is needed. Every change is in the audit log (`expiry_set`, `expiry_clear`).

## Per-user bill page
When a blocked phone opens the sign-in page, the billing page forwards it straight to its own bill (`/cgi-bin/bill`), so the customer sees the total due without tapping; the button stays as a fallback. If the phone's bill line has not reached the router yet, the bill page shows the generic title and message from Settings instead.
The billing page has a big "আপনার বিল দেখতে ক্লিক করুন" button. It opens `/cgi-bin/bill` on the router, which finds the phone's MAC from its IP and shows that customer's total due in large Bangla digits, with the unpaid months listed below, plus payment info and contact. The router gets the bills from the vault with every sync (`/tmp/netctl.bills`), so a payment marked in the panel shows up within about 20 seconds.

## When the net turns off, and extra time
- Each paying customer's card shows **Net on until …** (Bangladesh time) and how long is left: paid through December with due day 10 means the net runs until 9 January 11:59 PM. 🟠 = less than 3 days left; the **Off soon** filter lists them. Expired customers show **Net off since …**.
- **Extend time** keeps the net on without a payment: +1/3/7/15/30 days (counted from the current off time, or from now if the net is already off) or a chosen date and time. The bill stays due; when the extra time ends the customer is blocked again unless they paid. **Remove extra time** cancels it. Every change is in the audit log. Free (fee 0) customers without a fixed end time never turn off, so they have no Extend button.
- Customers can see it themselves on the Bangla page `http://192.168.1.1:8081/cgi-bin/bill` (while on the Xiaomi Wi‑Fi): "আপনার ইন্টারনেট চালু আছে … পর্যন্ত চালু থাকবে". Blocked customers see when their net stopped on the bill page.
- The `extend_until` column is added to `net_customers` automatically on first use. The router needs the new installer once (reboot it, the startup line re-installs) to show the status page.

## Open Wi‑Fi and the new-user page
- Customers with fee 0 are free connections (your own phone, TV): they never expire unless you give them a fixed end time.
- Settings → "Block unknown devices": devices whose MAC is not added to any customer get no internet, and any web page shows the Bangla new-user page ("আপনি এখনো অনুমতি পাননি", with the contact number). Customers with an unpaid bill still see the billing page. Applies within about 20 seconds; off by default.
- Add your own devices as free customers before turning it on. The router's own page (192.168.1.1) stays reachable for everyone.
- To make the Wi‑Fi open: router page → Network → Wireless → Edit → Wireless Security → Encryption "No Encryption" → Save → Save & Apply.
- Router side: nftables sets `known` (all registered MACs) and `guard` (holds `br-lan` only while the switch is on); unknown devices' port 80 goes to the new-user page on port 8082. MAC addresses can be spoofed, so this is a deterrent, not strong security.

## Setup
1. Merge and deploy (Workers Builds deploys on push to `main`). The tables are created automatically on first use; `npm run migrate` applies the same `migrations/0011_network.sql` if you prefer.
2. Vault → Network Control → Router → "Generate router key & install command". The key is shown once, with two ways to install:
   - **A) Startup line, no app needed:** open the router page `192.168.1.1` (phone or TV browser) → System → Startup → Local Startup, paste the line above `exit 0`, Save, then System → Reboot. The line waits 60 s for internet, then installs (log: `/tmp/netctl-install.log`). Leave it there; the installer is safe to re-run on every boot.
   - **B) SSH:** any SSH app (Termux, ConnectBot, JuiceSSH) → `root@192.168.1.1`, paste the command. It ends with "Done".
3. Within 1–3 minutes the panel shows the router as connected and the Devices tab lists phones; add customers from there.
4. Notice texts (title, message, payment info, contact, new-user page) are sent to the router with every sync, so a text edited in Settings shows on the phones within about a minute, with no reboot. The installer is only needed once to get this behaviour (reboot for setup A, or run the command for setup B) and again if the firewall, the sync script or the bill-page logic changes. **The 20-second Block, the instant captive page and the router-side exact end time need this installer to be run again once after this update** (reboot the router for setup A, or run the SSH command for setup B). Until then the router keeps syncing once a minute.

Rules for it to work: every user must be on the Xiaomi (OpenWrt) Wi‑Fi, and each phone must use its device MAC for this Wi‑Fi (Android: Wi‑Fi → network → Privacy → "Use device MAC"; iPhone: turn off "Private Wi‑Fi Address").

## Remove from the router
```
sed -i '/netctl-/d' /etc/crontabs/root; /etc/init.d/cron restart
nft delete table inet netctl
uci delete uhttpd.netctl; uci delete uhttpd.netctlnew; uci commit uhttpd; /etc/init.d/uhttpd restart
rm -rf /etc/netctl /www-netctl /www-netctl-new /usr/bin/netctl-sync /usr/bin/netctl-loop
```
