#!/usr/bin/ucode
// Light router agent: cron starts it once a minute, nothing stays running. No tcpdump, no logs, no address lists.
//   1. tells the vault which devices are on the network now (shown as Online / Offline)
//   2. takes the block rules from the answer and gives the blocked names to dnsmasq
'use strict';
import { popen, readfile, writefile, rename, unlink, mkdir, glob } from 'fs';

const R = getenv('BLK_ROOT') ?? '', DIR = R + '/tmp/blk', SAVED = R + '/etc/blk/policy.json', TZ = 6 * 3600;
const sh = (cmd) => popen(cmd, 'r')?.read('all') ?? '';
const load = (p) => { try { return json(readfile(p)); } catch (e) { return null; } };
let c = {};
for (let l in split(readfile(R + '/etc/netctl/config') ?? '', '\n')) { let m = match(l, /^([A-Z_]+)=['"]?([^'"]*)['"]?$/); if (m) c[m[1]] = m[2]; }
mkdir(R + '/tmp'); mkdir(DIR, 0700);

// ---------- 1. who is here ----------
function present() {
	let lease = {}, here = {};
	for (let l in split(readfile(R + '/tmp/dhcp.leases') ?? '', '\n')) { let f = split(l, ' '); if (length(f) > 3) lease[lc(f[1])] = [ f[2], f[3] == '*' ? '' : f[3] ]; }
	// A ping makes the router ask again; a device that has left does not answer and drops out of REACHABLE.
	let ips = filter(map(values(lease), (v) => v[0]), (ip) => match(ip, /^[0-9.]+$/));
	if (length(ips)) system('for i in ' + join(' ', ips) + '; do ping -c 1 -W 1 $i >/dev/null 2>&1 & done; sleep ' + (getenv('BLK_WAIT') ?? '10'));
	for (let l in split(sh('ip neigh show dev br-lan'), '\n')) { let m = match(l, /^([0-9.]+) +lladdr +([0-9a-fA-F:]{17}) .*REACHABLE/); if (m) here[lc(m[2])] = m[1]; }
	for (let o in split(sh('ubus list "hostapd.*" 2>/dev/null'), '\n')) {
		if (!match(o, /^hostapd\.[A-Za-z0-9_.-]+$/)) continue;
		let d; try { d = json(sh('ubus call ' + o + ' get_clients')); } catch (e) { continue; }
		for (let m, v in d?.clients) here[lc(m)] ??= lease[lc(m)]?.[0] ?? '';
	}
	return map(keys(here), (m) => [ m, here[m] || (lease[m]?.[0] ?? ''), lease[m]?.[1] ?? '', 0, 0 ]);
}

let policy = load(SAVED);
if (c.URL && c.KEY) {
	let body = DIR + '/body', answer = DIR + '/answer'; unlink(answer);
	writefile(body, sprintf('%J', { key: c.KEY, now: time() * 1000, batch: '', log: [], vpn: [], usage: present(), policy: policy?.id ?? '' }));
	let rc = system([ 'uclient-fetch', '-q', '-T', '20', '-O', answer, '--post-file=' + body, c.URL + '/api/monitor/router/sync' ]); unlink(body);
	let a = rc == 0 ? load(answer) : null; unlink(answer);
	if (a?.ok && a.policy) { policy = a.policy; mkdir(R + '/etc/blk'); writefile(SAVED, sprintf('%J', policy)); }
}

// ---------- 2. block the names ----------
// Only rules for everybody: DNS blocking cannot tell one device from another.
const NAME = /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/;
let now = ((time() + TZ) % 86400) / 60, min = (s) => { let p = split(s, ':'); return +p[0] * 60 + +p[1]; };
let own = replace(replace(c.URL ?? '', /^https?:\/\//, ''), /[\/:].*$/, ''), names = {};
for (let r in policy?.rules) {
	if (r.macs != null || r.all) continue;
	if (r.from) { let a = min(r.from), b = min(r.to); if (!(a < b ? now >= a && now < b : now >= a || now < b)) continue; }
	for (let d in r.domains) {
		let n = replace(lc(d), /^\*\./, '');
		// never the vault itself, nor a name above it
		if (match(n, NAME) && n != own && substr(own, -(length(n) + 1)) != '.' + n) names[n] = true;
	}
}
let text = join('', map(sort(keys(names)), (n) => 'address=/' + n + '/#\n'));
for (let f in glob(R + '/var/etc/dnsmasq.conf.*')) {
	let dir = match(readfile(f) ?? '', /(^|\n)conf-dir=([^,\n]+)/)?.[2]; if (!dir) continue;
	let out = R + dir + '/blk.conf';
	if ((readfile(out) ?? '') == text) continue;
	mkdir(R + dir); writefile(out, text); system('/etc/init.d/dnsmasq restart');
}
// Devices with their own DNS server are sent to the router's.
if (system('nft list table inet blk >/dev/null 2>&1') != 0)
	system('nft -f /usr/share/blk/dns.nft');
