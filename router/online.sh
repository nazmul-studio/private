#!/bin/sh
# Tells the vault which devices are on the network now and how much each one used (Network Control -> Online). Cron runs it once a minute.
. /etc/netctl/config
T=/tmp/netctl-online; L=/tmp/dhcp.leases; P=/tmp/netctl-usage
[ -s "$L" ] || exit 0
# Byte counters in the kernel, one per device
nft list table inet netusage >/dev/null 2>&1 || nft -f - <<'N'
table inet netusage {
	set up { type ether_addr; size 512; flags dynamic; counter; }
	set down { type ipv4_addr; size 512; flags dynamic; counter; }
	chain count {
		type filter hook forward priority 10; policy accept;
		iifname "br-lan" update @up { ether saddr }
		oifname "br-lan" meta nfproto ipv4 update @down { ip daddr }
	}
}
N
# A ping makes the router ask again: a device that has left does not answer and is no longer REACHABLE.
for ip in $(awk '{print $3}' "$L"); do ping -c 1 -W 1 "$ip" >/dev/null 2>&1 & done
sleep 10
{
  ip neigh show dev br-lan | awk '/REACHABLE/ {print $3}'
  for i in $(iwinfo 2>/dev/null | awk '/ESSID/ {print $1}'); do iwinfo "$i" assoclist | awk '/^[0-9A-Fa-f][0-9A-Fa-f]:/ {print $1}'; done
} | tr 'A-F' 'a-f' > "$T.macs"
# "<address> <bytes>" for every counter, which then starts again from zero
take() { nft list set inet netusage "$1" | tr '{,' '\n\n' | awk '{ for (i = 2; i < NF; i++) { if ($i == "counter") k = $(i-1); if ($i == "bytes") print k, $(i+1) } }'; nft flush set inet netusage "$1"; }
take up > "$T.up"; take down > "$T.down"
# Usage that could not be sent stays in $P ("mac down up") and goes with the next report.
touch "$P"
awk -v P="$P" -v U="$T.up" -v D="$T.down" '
  FILENAME == ARGV[1] { mac[$3] = tolower($2); next }
  FILENAME == P { d[$1] += $2; u[$1] += $3; next }
  FILENAME == U { u[tolower($1)] += $2; next }
  FILENAME == D { if ($1 in mac) d[mac[$1]] += $2; next }
  END { for (m in u) if (!(m in d)) d[m] = 0; for (m in d) printf "%s %.0f %.0f\n", m, d[m], u[m] }
' "$L" "$P" "$T.up" "$T.down" > "$T.sum"
mv "$T.sum" "$P"
awk -v H="$T.macs" -v P="$P" '
  FILENAME == H { here[$1] = 1; next }
  FILENAME == P { d[$1] = $2; u[$1] = $3; next }
  { m = tolower($2); if ((m in here) || (m in d)) printf "%d %s %s %s %.0f %.0f\n", (m in here), m, $3, $4, d[m], u[m] }
' "$T.macs" "$P" "$L" > "$T.body"
wget -q -T 20 -O /dev/null --post-file="$T.body" "$URL/api/net/router/online?k=$KEY" && rm -f "$P"
rm -f "$T.macs" "$T.up" "$T.down" "$T.body"
