#!/bin/sh
# Tells the vault which devices are on the network right now (Network Control shows them as Online). Cron runs it once a minute.
. /etc/netctl/config
T=/tmp/netctl-online; L=/tmp/dhcp.leases
[ -s "$L" ] || exit 0
# A ping makes the router ask again: a device that has left does not answer and is no longer REACHABLE.
for ip in $(awk '{print $3}' "$L"); do ping -c 1 -W 1 "$ip" >/dev/null 2>&1 & done
sleep 10
{
  ip neigh show dev br-lan | awk '/REACHABLE/ {print $3}'
  for i in $(iwinfo 2>/dev/null | awk '/ESSID/ {print $1}'); do iwinfo "$i" assoclist | awk '/^[0-9A-Fa-f][0-9A-Fa-f]:/ {print $1}'; done
} | tr 'A-F' 'a-f' > "$T.macs"
awk 'NR == FNR { here[$1] = 1; next } tolower($2) in here' "$T.macs" "$L" > "$T.body"
wget -q -T 20 -O /dev/null --post-file="$T.body" "$URL/api/net/router/online?k=$KEY"
rm -f "$T.macs" "$T.body"
