#!/bin/sh
# Light router agent for OpenWrt 23.05 or newer. It removes the old Router Monitor first. Safe to run again.
#   sh install.sh          install or update
#   sh install.sh remove   take it off the router
# The Network Control installer must have run before, it stores the vault address and the router key.
set -e
SRC="${SRC:-https://raw.githubusercontent.com/nazmul-studio/private/main/router}"
H=/usr/share/blk

cron_clear() { touch /etc/crontabs/root; sed -i '/rmon\/lists.sh/d; /blk\.uc/d' /etc/crontabs/root; }
drop_blk() {
  nft delete table inet blk 2>/dev/null || true
  rm -rf "$H" /etc/blk /tmp/blk
  for f in /var/etc/dnsmasq.conf.*; do d=$(sed -n 's/^conf-dir=\([^,]*\).*/\1/p' "$f" 2>/dev/null); [ -n "$d" ] && rm -f "$d/blk.conf"; done
}

if [ "$1" != remove ]; then
  [ -s /etc/netctl/config ] || { echo "No router key found. First run the installer from the vault: Network Control -> Router."; exit 1; }
  T=/tmp/blk-install; rm -rf "$T"; mkdir -p "$T"
  for f in blk.uc dns.nft; do
    uclient-fetch -q -T 30 -O "$T/$f" "$SRC/$f" && [ -s "$T/$f" ] || { echo "Could not get $f, nothing was changed"; exit 1; }
  done
fi

echo "Removing the old Router Monitor"
if [ -x /etc/init.d/rmon ]; then /etc/init.d/rmon stop || true; /etc/init.d/rmon disable || true; fi
nft delete table inet rmon 2>/dev/null || true
rm -rf /etc/init.d/rmon /usr/share/rmon /etc/rmon /tmp/rmon
cron_clear

if [ "$1" = remove ]; then
  drop_blk; /etc/init.d/cron restart; /etc/init.d/dnsmasq restart; echo "Removed."; exit 0
fi

mkdir -p "$H"; cp "$T/blk.uc" "$T/dns.nft" "$H/"; rm -rf "$T"
echo "* * * * * /usr/bin/ucode $H/blk.uc" >> /etc/crontabs/root
/etc/init.d/cron enable; /etc/init.d/cron restart
/usr/bin/ucode "$H/blk.uc"
echo "Done. Vault -> Router Monitor shows who is online within a minute."
