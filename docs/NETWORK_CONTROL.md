# Network Control (home ISP billing + router blocking)

Sidebar → Wi‑Fi icon. Customers, their devices (MAC), monthly fee and "টাকা পেয়েছি" (cash received). On the due day (default the 10th, Bangladesh time) every customer who has not paid the current month is blocked automatically. Blocked phones get no internet; any web page they open shows a Bangla notice page served by the router ("আপনার প্যাকেজের মেয়াদ শেষ").

## How it works
- Router: Xiaomi Mi Router 4C on OpenWrt 23.05+. It is behind CGNAT, so the vault never connects to it.
- Every minute `/usr/bin/netctl-sync` on the router POSTs its DHCP leases to `/api/net/router/sync?k=<router key>` and gets back the list of blocked MACs.
- The router puts them into an nftables set (`table inet netctl`): forwarding is dropped, DNS is answered by the router, port 80 is redirected to the notice page on port 8081 (uhttpd). Phones show "Sign in to Wi‑Fi network". HTTPS sites cannot be redirected; they just do not load.
- If the vault cannot be reached, the router keeps the last list (nobody gets unblocked or blocked by accident).
- The router key is generated in the panel (Router tab), shown once, and only its SHA-256 is stored (`net_router`). Generating a new key disables the old one.

## Setup
1. Merge and deploy (Workers Builds deploys on push to `main`). The tables are created automatically on first use; `npm run migrate` applies the same `migrations/0011_network.sql` if you prefer.
2. Vault → Network Control → Router → "Router key ও install কমান্ড বানান". Copy the command.
3. Phone on the router's Wi‑Fi, Termux: `ssh root@192.168.1.1`, paste the command, Enter. It ends with "Done".
4. Within 1–2 minutes the panel shows the router as connected and the Devices tab lists phones; add customers from there.

Rules for it to work: every user must be on the Xiaomi (OpenWrt) Wi‑Fi, and each phone must use its device MAC for this Wi‑Fi (Android: Wi‑Fi → network → Privacy → "Use device MAC"; iPhone: turn off "Private Wi‑Fi Address").

## Remove from the router
```
sed -i '/netctl-sync/d' /etc/crontabs/root; /etc/init.d/cron restart
nft delete table inet netctl
uci delete uhttpd.netctl; uci commit uhttpd; /etc/init.d/uhttpd restart
rm -rf /etc/netctl /www-netctl /usr/bin/netctl-sync
```
