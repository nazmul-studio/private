#!/bin/sh
# Counts download / upload per device and sends the running totals to the vault. Cron runs it every 5 minutes.
. /etc/netctl/config
E=/tmp/netctl.usage.epoch; L=/tmp/dhcp.leases; B=/tmp/netctl.usage.body
if ! nft list table inet netctl_usage >/dev/null 2>&1 || [ ! -s "$E" ]; then
  nft delete table inet netctl_usage 2>/dev/null
  # Priority -4: after the block and speed rules, so dropped packets are not counted.
  nft -f - <<'NFT' || exit 1
table inet netctl_usage {
  set tx4 { type ipv4_addr; size 1024; flags dynamic; }
  set rx4 { type ipv4_addr; size 1024; flags dynamic; }
  chain usage_fwd {
    type filter hook forward priority -4; policy accept;
    iifname "br-lan" oifname != "br-lan" update @tx4 { ip saddr counter }
    oifname "br-lan" iifname != "br-lan" update @rx4 { ip daddr counter }
  }
}
NFT
  echo "$(date +%s)-$$" > "$E"
fi
# $1 = set name, $2 = line letter. Prints "<letter> <ip> <bytes>".
totals() {
  nft list set inet netctl_usage "$1" | tr ',{}' '\n\n\n' | awk -v t="$2" '{ip = ""; b = ""; for (i = 1; i <= NF; i++) { if ($i ~ /^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/) ip = $i; if ($i == "bytes") b = $(i + 1) } if (ip != "" && b != "") print t, ip, b}'
}
{ echo "E $(cat "$E")"; totals tx4 T; totals rx4 R; cat "$L" 2>/dev/null; } > "$B"
wget -q -T 20 -O /dev/null --post-file="$B" "$URL/api/net/router/usage?k=$KEY"
rm -f "$B"
