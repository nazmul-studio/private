#!/bin/sh
# Router Monitor: public address lists for the "Known VPN services", "Tor" and "DoH" switches. Cron starts this every 30 minutes; it works once a day,
# or until the first download after a reboot has succeeded. The lists live in RAM. "lists.sh force" loads them now.
D=/tmp/rmon; mkdir -p "$D"; chmod 700 "$D"
VPN_LIST=1; TOR_LIST=1; DOH_LIST=1
[ -f /etc/rmon/config ] && . /etc/rmon/config
# Own sites are on Cloudflare addresses that the public DoH list also contains. They are taken out of the list again on every run.
OWN_SITES="${OWN_SITES:-itsnazmul.cv www.itsnazmul.cv vault.itsnazmul.cv admin.itsnazmul.cv}"
own() {
  u=$([ -f /etc/netctl/config ] && . /etc/netctl/config; echo "$URL"); u=${u#*://}
  for h in $OWN_SITES ${u%%/*}; do
    for ip in $(nslookup "$h" 127.0.0.1 2>/dev/null | awk '/^Address/ { print $NF }' | grep -E '^[0-9]+(\.[0-9]+){3}$'); do
      nft delete element inet rmon doh4 "{ $ip }" 2>/dev/null
    done
  done
}
[ "$1" = force ] || [ -z "$(find "$D/lists.ok" -mmin -1440 2>/dev/null)" ] || { own; exit 0; }
nft list set inet rmon tor4 >/dev/null 2>&1 || exit 0 # sync.uc has not made the table yet, the next run will find it

# fill <set> <file>: 300 addresses per command, because one big command needs more memory than a 64 MB router has
fill() {
  awk -v s="$1" '/^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/ { b = b (n++ ? "," : "") $0; if (n == 300) { print "add element inet rmon " s " {" b "}"; n = 0; b = "" } } END { if (n) print "add element inet rmon " s " {" b "}" }' "$2" > "$D/fill"
  [ -s "$D/fill" ] || return 1
  nft flush set inet rmon "$1"
  while read -r l; do echo "$l" | nft -f - 2>/dev/null || logger -t rmon "part of list $1 not loaded"; done < "$D/fill"
}
# a.b.c.d/n lines -> the /24 networks they touch
nets() {
  awk -F'[./]' 'NF >= 4 { p = NF > 4 ? $5 : 32; if (p < 12) next; n = $1 * 65536 + $2 * 256 + $3; m = p < 24 ? 2 ^ (24 - p) : 1
    for (i = 0; i < m; i++) if (n + i != last) { last = n + i; print int(last / 65536) "." int(last / 256) % 256 "." last % 256 ".0" } }' "$1"
}
get() { uclient-fetch -q -T 30 -O "$D/raw" "$1" && [ -s "$D/raw" ]; }
bad=0
if [ "$DOH_LIST" = 1 ]; then
  printf '%s\n' 1.1.1.1 1.0.0.1 1.1.1.2 1.0.0.2 1.1.1.3 1.0.0.3 8.8.8.8 8.8.4.4 9.9.9.9 149.112.112.112 9.9.9.10 208.67.222.222 208.67.220.220 94.140.14.14 94.140.15.15 185.228.168.9 185.228.169.9 > "$D/ip"
  get https://raw.githubusercontent.com/dibdot/DoH-IP-blocklists/master/doh-ipv4.txt && cut -d' ' -f1 "$D/raw" >> "$D/ip" || bad=1
  fill doh4 "$D/ip"
fi
if [ "$TOR_LIST" = 1 ]; then
  get https://raw.githubusercontent.com/alireza-rezaee/tor-nodes/main/latest.guards.csv && cut -d, -f2 "$D/raw" | tr -d ' "' > "$D/ip" && fill tor4 "$D/ip" || bad=1
fi
if [ "$VPN_LIST" = 1 ]; then
  get https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output/vpn/ipv4.txt && nets "$D/raw" > "$D/ip" && fill vpn4 "$D/ip" || bad=1
fi
own
rm -f "$D/raw" "$D/ip" "$D/fill"
if [ "$bad" = 0 ]; then touch "$D/lists.ok"; logger -t rmon "address lists loaded"; else logger -t rmon "an address list could not be downloaded, next try in 30 minutes"; fi
