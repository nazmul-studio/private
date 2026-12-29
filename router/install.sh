#!/bin/sh
# Online / offline and download / upload reports for Network Control. It also removes the old Router Monitor. Safe to run again.
#   sh install.sh          install or update
#   sh install.sh remove   take it off the router
# The Network Control installer must have run before, it stores the vault address and the router key.
set -e
SRC="${SRC:-https://raw.githubusercontent.com/nazmul-studio/private/main/router}"
BIN=/usr/bin/netctl-online
USE=/usr/bin/netctl-usage

if [ "$1" != remove ]; then
  [ -s /etc/netctl/config ] || { echo "No router key found. First run the installer from the vault: Network Control -> Router."; exit 1; }
  for f in online usage; do
    uclient-fetch -q -T 30 -O /tmp/$f.sh "$SRC/$f.sh" && [ -s /tmp/$f.sh ] || { echo "Could not get $f.sh, nothing was changed"; exit 1; }
  done
fi

echo "Removing the old Router Monitor"
if [ -x /etc/init.d/rmon ]; then /etc/init.d/rmon stop || true; /etc/init.d/rmon disable || true; fi
nft delete table inet rmon 2>/dev/null || true
nft delete table inet blk 2>/dev/null || true
rm -rf /etc/init.d/rmon /usr/share/rmon /etc/rmon /tmp/rmon /usr/share/blk /etc/blk /tmp/blk
for f in /var/etc/dnsmasq.conf.*; do d=$(sed -n 's/^conf-dir=\([^,]*\).*/\1/p' "$f" 2>/dev/null); if [ -n "$d" ]; then rm -f "$d/blk.conf"; fi; done
/etc/init.d/dnsmasq restart
touch /etc/crontabs/root
sed -i '/rmon\/lists.sh/d; /blk\.uc/d; /netctl-online/d; /netctl-usage/d' /etc/crontabs/root
rm -f "$BIN" "$USE" /tmp/netctl.usage.epoch
nft delete table inet netctl_usage 2>/dev/null || true

if [ "$1" != remove ]; then
  mv /tmp/online.sh "$BIN"; mv /tmp/usage.sh "$USE"; chmod +x "$BIN" "$USE"
  echo "* * * * * $BIN" >> /etc/crontabs/root
  echo "*/5 * * * * $USE" >> /etc/crontabs/root
  if [ "$(uci -q get 'firewall.@defaults[0].flow_offloading')" = "1" ]; then
    echo "Warning: flow offloading is on, so download / upload will be counted too low. Turn it off in Network -> Firewall."
  fi
fi
/etc/init.d/cron enable; /etc/init.d/cron restart
if [ "$1" != remove ]; then "$BIN"; "$USE"; echo "Done. Vault -> /online.html shows who is online and how much they used."; else echo "Removed."; fi
