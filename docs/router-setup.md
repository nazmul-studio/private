# Router Monitor: router setup

For the Xiaomi Mi Router 4C (R4CM, 64 MB RAM, 16 MB flash) with OpenWrt 23.05 or newer. OpenWrt must already be installed and the router must have internet.
The files are in `router/`. You run the installer yourself; the vault never connects to the router.

## How it works
- The router sends what it saw to the vault every 20 seconds (`POST /api/monitor/router/sync`) and gets the rules back in the answer. It is behind CGNAT, so it always makes the connection itself.
- **Logging:** `tcpdump-mini` listens on `br-lan`, but only to the first packets of a connection. `capture.uc` reads the site name from them: TLS server name (HTTPS), `Host` header (HTTP). For QUIC the name is encrypted: the entry gets the name that the same device used over HTTPS for the same server address (seen earlier, or up to 5 seconds later), otherwise the server's IP address is shown.
- **Blocking:** `sync.uc` writes the rules into the firewall. nftables does ports, addresses, VPN handshakes and "internet off". nftables cannot search for text, so site names are matched by the `string` match of `iptables-nft`.
- DNS is not used for logging or blocking, and dnsmasq query logging is switched off.
- The app name (YouTube, TikTok, ...) is worked out from the site name with the list in `public/assets/monitor/apps.js`.

Two things differ from the first plan:
- **No nDPI / netifyd.** Its makers ask for at least 256 MB of RAM, this router has 64 MB. The vault already accepts an nDPI app name in a report, but no script here sends one.
- **No NFLOG.** The `libpcap` package of OpenWrt appears to be built without NFLOG capture, so `tcpdump` reads `br-lan` directly.

## What cannot be blocked
- **Encrypted Client Hello (ECH):** the real site name is hidden, only an outer name such as `cloudflare-ech.com` is visible.
- **Obfuscated VPNs** and a VPN on someone's own server that looks like normal HTTPS.
- **Mobile data:** that traffic never passes this router.
- A device can change its MAC address (random / private MAC). It then shows up as a new device without a name.

## 1. Vault
1. `npm run migrate` creates the tables. **It also deletes the old `dns_audit` table and its history for good.**
2. In `wrangler.jsonc` set `"ROUTER_MONITOR_PROVIDER": "http"`. With `mock` the section shows demo data. No page code changes.
3. Deploy.

No new secret is needed: the router uses its Network Control key. Other settings in `wrangler.jsonc`: `MONITOR_RETENTION_DAYS` (30) and `MONITOR_DAILY_LIMIT` (40000 log entries a day).

## 2. Router key (API key)
The key and the vault address are read from `/etc/netctl/config`.
- **Network Control already works on this router:** nothing to do, the key is there.
- **Not yet:** vault -> Network Control -> Router -> "Generate router key & install command", then run that command on the router (`docs/NETWORK_CONTROL.md`).

A new key switches the old one off, so generate one only if you also run the Network Control installer again. Never put the key into Git. The vault stores only its SHA-256.

## 3. Install
Connect with SSH (Termux, JuiceSSH or a PC): `ssh root@192.168.1.1`.

**A) From GitHub**, after the branch is merged into `main`:
```sh
wget -O /tmp/install.sh https://raw.githubusercontent.com/nazmul-studio/private/main/router/install.sh
sh /tmp/install.sh
```
Before the merge, use the branch:
```sh
wget -O /tmp/install.sh https://raw.githubusercontent.com/nazmul-studio/private/feature/router-monitor/router/install.sh
SRC=https://raw.githubusercontent.com/nazmul-studio/private/feature/router-monitor/router sh /tmp/install.sh
```
**B) From a PC**, in the folder of this repo:
```sh
scp -O -r router root@192.168.1.1:/tmp/
ssh root@192.168.1.1 sh /tmp/router/install.sh
```

The installer
1. checks for the firewall and the key,
2. installs `tcpdump-mini iptables-nft ip6tables-nft iptables-mod-filter iptables-mod-conntrack-extra zram-swap` (about 0.5 MB with what they need),
3. copies the scripts to `/usr/share/rmon`, the service to `/etc/init.d/rmon` and the settings to `/etc/rmon/config`,
4. switches flow offloading off (offloaded traffic skips the firewall) and DNS query logging off,
5. adds a cron line for the address lists and starts the service.

It ends with "Done". If a download fails it stops; run it again, that is safe. The logo in the Router Monitor header then turns green and says "Connected".

## 4. First use
1. Router Monitor -> Devices & users: check the names. They come from Network Control. "Edit name" stores a separate name for this section and does not change billing.
2. Block rules: try one site for one device. It took 10 to 17 seconds to work in the test.
3. VPN protection: the main switch starts **off**. Start with "Blocklist". "Strict" allows only websites (TCP 80 and 443), time sync and the router's DNS, so games and calls stop.

## Settings on the router
`/etc/rmon/config`, then `/etc/init.d/rmon restart`:

| Setting | Default | Meaning |
|---|---|---|
| `LAN` | `br-lan` | network that is watched |
| `INTERVAL` | `20` | seconds between two reports |
| `DOH_LIST`, `TOR_LIST`, `VPN_LIST` | `1` | load this address list once a day. All three need about 5 MB of RAM. Set `VPN_LIST='0'` first if memory is short |
| `VPN_LIST_WEB` | `0` | `1` = the VPN list also blocks websites (TCP 80 and 443) on those addresses. Normal sites on the same servers stop too |

The lists are public: [X4BNet/lists_vpn](https://github.com/X4BNet/lists_vpn), [dibdot/DoH-IP-blocklists](https://github.com/dibdot/DoH-IP-blocklists), [alireza-rezaee/tor-nodes](https://github.com/alireza-rezaee/tor-nodes). They are kept in RAM and loaded again after a reboot.

## Check and stop
```sh
logread -e rmon                 # messages
nft list table inet rmon        # firewall part
iptables-nft -S                 # site names
free                            # memory
/etc/init.d/rmon stop           # nothing is blocked or logged until the next start
```
If the vault cannot be reached, the last rules stay active, also after a reboot.

## Uninstall
```sh
wget -O /tmp/install.sh https://raw.githubusercontent.com/nazmul-studio/private/main/router/install.sh
sh /tmp/install.sh remove
```
This removes the rules, the scripts, the settings and the cron line. Network Control keeps working. Flow offloading stays off, because the speed limiter needs that too. To remove the packages as well:
```sh
opkg remove iptables-mod-conntrack-extra iptables-mod-filter ip6tables-nft iptables-nft tcpdump-mini
```

## Memory
- `zram-swap` keeps rarely used memory compressed in RAM. Check with `cat /proc/swaps`.
- If the vault cannot be reached, at most 64 KB of log lines wait on the router (about 900 connections). Later ones are not logged.
- With less than 3 MB free, reports pause and the vault shows "Disconnected". The block rules stay active.
- If the RAM runs out, the kernel stops the Router Monitor before anything else; it starts again after 10 seconds.

## Known issues
- **Tested in an emulator only.** OpenWrt 24.10.8 for the same processor type (MIPS 24Kc) with 64 MB of RAM, not on a real Mi 4C. Wi-Fi drivers need extra memory and the real processor is slower, so watch `free` and the internet speed on the first day.
- **Dropped second connection (not examined).** In that emulator, two SSH connections to the test router failed one after the other, about a minute after it had been restarted. The next try worked and the router had not restarted. The emulated clock had moved only about 5 seconds in 40, and the test computer was low on memory, so a stalled emulator is the likely cause. That is a guess. No file in `router/` is known to be involved. If SSH or the internet stops on the real router, run `/etc/init.d/rmon stop` and see whether it comes back.
- **Failed package downloads (not examined).** In a later test with 256 MB, after Router Monitor had been removed, `opkg` could not download some packages: `Failed to send request: Operation not permitted`. The cause is unknown. If it happens, wait a minute and run the installer again.
- **Installing from GitHub (way A) has not been tried**, only copied files (way B).
- Connections that are already open keep working after a block until the app closes them.
- While a site or app rule applies to a device, QUIC (UDP 443) is blocked for it, so that the browser uses HTTPS, where the name is visible. The same happens for everyone while "Known VPN services" or "DoH" is on.
- A name can slip through if it is split across two packets. Very short names can also match too much: `t.co` also stops `www.t.com`, and the log then says "Allowed".
- "Internet off" for a device is not written to the log, only the rule itself is. IPv6 traffic is neither logged nor counted; the "IPv6" switch blocks it.
