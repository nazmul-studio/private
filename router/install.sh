#!/bin/sh
# Online / offline report for Network Control. It also removes the old Router Monitor. Safe to run again.
#   sh install.sh          install or update
#   sh install.sh remove   take it off the router
# The Network Control installer must have run before, it stores the vault address and the router key.
set -e
SRC="${SRC:-https://raw.githubusercontent.com/nazmul-studio/private/main/router}"
BIN=/usr/bin/netctl-online

if [ "$1" != remove ]; then
  [ -s /etc/netctl/config ] || { echo "No router key found. First run the installer from the vault: Network Control -> Router."; exit 1; }
  uclient-fetch -q -T 30 -O /tmp/online.sh "$SRC/online.sh" && [ -s /tmp/online.sh ] || { echo "Could not get online.sh, nothing was changed"; exit 1; }
fi

echo "Removing the old Router Monitor"
if [ -x /etc/init.d/rmon ]; then /etc/init.d/rmon stop || true; /etc/init.d/rmon disable || true; fi
nft delete table inet rmon 2>/dev/null || true
nft delete table inet blk 2>/dev/null || true
nft delete table inet netusage 2>/dev/null || true
# Offloaded connections skip the firewall and would not be counted
uci -q set "firewall.@defaults[0].flow_offloading=0" && uci commit firewall && /etc/init.d/firewall reload
rm -rf /etc/init.d/rmon /usr/share/rmon /etc/rmon /tmp/rmon /usr/share/blk /etc/blk /tmp/blk
for f in /var/etc/dnsmasq.conf.*; do d=$(sed -n 's/^conf-dir=\([^,]*\).*/\1/p' "$f" 2>/dev/null); if [ -n "$d" ]; then rm -f "$d/blk.conf"; fi; done
/etc/init.d/dnsmasq restart
touch /etc/crontabs/root
sed -i '/rmon\/lists.sh/d; /blk\.uc/d; /netctl-online/d' /etc/crontabs/root
rm -f "$BIN"

if [ "$1" != remove ]; then
  mv /tmp/online.sh "$BIN"; chmod +x "$BIN"
  echo "* * * * * $BIN" >> /etc/crontabs/root
fi
/etc/init.d/cron enable; /etc/init.d/cron restart
if [ "$1" != remove ]; then "$BIN"; echo "Done. Vault -> Network Control shows who is online."; else echo "Removed."; fi
