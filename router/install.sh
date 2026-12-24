#!/bin/sh
# Router Monitor for OpenWrt 23.05 or newer (firewall4). Safe to run again: it replaces its own files only and keeps /etc/rmon/config.
#   sh install.sh          install or update
#   sh install.sh remove   take everything off the router again
# The Network Control installer must have run before, it stores the vault address and the router key.
set -e
SRC="${SRC:-https://raw.githubusercontent.com/nazmul-studio/private/main/router}"
H=/usr/share/rmon
FILES="common.uc capture.uc sync.uc rmon.nft lists.sh rmon.init rmon.conf"

if [ "$1" = remove ]; then
  [ -x /etc/init.d/rmon ] && { /etc/init.d/rmon stop; /etc/init.d/rmon disable; }
  [ -f /etc/crontabs/root ] && { sed -i '/rmon\/lists.sh/d' /etc/crontabs/root; /etc/init.d/cron restart; }
  rm -rf /etc/init.d/rmon "$H" /etc/rmon /tmp/rmon
  echo "Removed. The packages stay installed: tcpdump-mini iptables-nft ip6tables-nft iptables-mod-filter iptables-mod-conntrack-extra zram-swap"
  exit 0
fi

echo "[1/5] Checks"
command -v nft >/dev/null && command -v ucode >/dev/null || { echo "This OpenWrt has no nftables firewall (firewall4). Version 23.05 or newer is needed."; exit 1; }
[ -s /etc/netctl/config ] || grep -q '^KEY=' /etc/rmon/config 2>/dev/null || { echo "No router key found. First run the installer from the vault: Network Control -> Router."; exit 1; }

echo "[2/5] Packages (about 0.5 MB)"
P="tcpdump-mini iptables-nft ip6tables-nft iptables-mod-filter iptables-mod-conntrack-extra zram-swap" # zram-swap: compressed swap in RAM
if command -v apk >/dev/null; then apk update >/dev/null && apk add $P; else opkg update >/dev/null && opkg install $P; fi

echo "[3/5] Files"
D=$(cd "$(dirname "$0")" 2>/dev/null && pwd); T=/tmp/rmon-install; rm -rf "$T"; mkdir -p "$T" "$H" /etc/rmon
for f in $FILES; do
  if [ -f "$D/capture.uc" ]; then cp "$D/$f" "$T/$f"; else uclient-fetch -q -T 30 -O "$T/$f" "$SRC/$f"; fi
  [ -s "$T/$f" ] || { echo "Could not get $f"; exit 1; }
done
[ -x /etc/init.d/rmon ] && /etc/init.d/rmon stop
cp "$T"/*.uc "$T/rmon.nft" "$T/lists.sh" "$H/"; cp "$T/rmon.init" /etc/init.d/rmon; chmod +x "$H/lists.sh" /etc/init.d/rmon
[ -f /etc/rmon/config ] || cp "$T/rmon.conf" /etc/rmon/config
chmod 600 /etc/rmon/config; rm -rf "$T"

echo "[4/5] Router settings"
# Offloaded connections skip the firewall: they could not be counted or blocked.
if [ "$(uci -q get 'firewall.@defaults[0].flow_offloading')" = 1 ] || [ "$(uci -q get 'firewall.@defaults[0].flow_offloading_hw')" = 1 ]; then
  uci set 'firewall.@defaults[0].flow_offloading=0'; uci set 'firewall.@defaults[0].flow_offloading_hw=0'; uci commit firewall; /etc/init.d/firewall restart
fi
# DNS queries are not logged.
if [ "$(uci -q get 'dhcp.@dnsmasq[0].logqueries')" = 1 ]; then uci set 'dhcp.@dnsmasq[0].logqueries=0'; uci commit dhcp; /etc/init.d/dnsmasq restart; fi
touch /etc/crontabs/root; sed -i '/rmon\/lists.sh/d' /etc/crontabs/root
echo "*/30 * * * * $H/lists.sh" >> /etc/crontabs/root
/etc/init.d/cron enable; /etc/init.d/cron restart

echo "[5/5] Start"
/etc/init.d/rmon enable; /etc/init.d/rmon start; sleep 8
"$H/lists.sh" force &
nft list table inet rmon >/dev/null && echo "Done. Vault -> Router Monitor shows the router as connected within a minute. Messages: logread -e rmon"
