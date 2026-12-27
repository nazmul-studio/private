#!/usr/bin/ucode
// Router Monitor: one round of work, started every few seconds by /etc/init.d/rmon.
//   1. sends what the router saw since the last round to the vault (POST /api/monitor/router/sync)
//   2. takes the policy from the answer and writes it into the firewall. If the vault cannot be reached the last policy stays in force.
// The vault never connects to the router: the router is behind CGNAT, and this way no router password leaves the house.
'use strict';
import { popen, readfile, writefile, rename, unlink, stat, mkdir, chmod } from 'fs';
import { DIR, CAP, ACTIVE, config, load, save } from './common.uc';

const HOME = replace(sourcepath(), /\/[^\/]+$/, ''), POLICY = '/etc/rmon/policy.json', STATE = DIR + '/state.json', PENDING = DIR + '/pending.json';
// Numbers used in the firewall set "try". 1000 and more = 1000 + rule number.
const KINDS = { wireguard: 1, openvpn: 2, ipsec: 3, l2tp: 4, pptp: 5, vpnServices: 6, tor: 7, proxy: 8, doh: 9 };
const MAX_ROWS = 400, TZ = 6 * 3600; // rows per report, Bangladesh time

mkdir(DIR); chmod(DIR, 0700);
const c = config(), now = time();
const sh = (cmd) => { let p = popen(cmd, 'r'), out = p.read('all'); return p.close() == 0 ? out : null; };
const note = (s) => system([ 'logger', '-t', 'rmon', s ]);

// ---------- 1. what the router saw ----------
function counters(set) {
	let out = sh('nft -j list set inet rmon ' + set + ' 2>/dev/null'); if (out == null) return null;
	let list = [];
	for (let o in json(out).nftables) for (let e in o?.set?.elem) push(list, [ e.elem?.val ?? e.val, e.elem?.counter ?? {} ]);
	return list;
}
// ip -> [mac, name] from the DHCP leases and the ARP table
function neighbours() {
	let map = {};
	for (let l in split(readfile('/tmp/dhcp.leases') ?? '', '\n')) { let f = split(l, ' '); if (length(f) > 3) map[f[2]] = [ lc(f[1]), f[3] == '*' ? '' : f[3] ]; }
	for (let l in split(readfile('/proc/net/arp') ?? '', '\n')) { let f = split(l, /[ \t]+/); if (f[2] == '0x2' && f[5] == c.LAN) map[f[0]] = [ lc(f[3]), map[f[0]]?.[0] == lc(f[3]) ? map[f[0]][1] : '' ]; }
	return map;
}
function report(state) {
	let rows = {}, vpn = {}, use = {}, near = neighbours(), ipOf = {}, nameOf = {};
	for (let ip, n in near) { ipOf[n[0]] = ip; if (n[1]) nameOf[n[0]] = n[1]; }
	const add = (t, mac, ip, host, proto, rule, hits) => { let k = join('|', [ mac, ip, host, proto, rule ]), r = rows[k]; if (r) { r[6] += hits; r[0] = t; } else rows[k] = [ t, mac, ip, host, proto, rule, hits ]; };

	if (rename(CAP, CAP + '.work'))
		for (let l in split(readfile(CAP + '.work') ?? '', '\n')) { let f = split(l, '\t'); if (length(f) == 6) add(+f[0], f[1], f[2], f[3], f[4], f[5], 1); }
	unlink(CAP + '.work');

	// Refused connections. The set is emptied after reading; the few milliseconds between both commands do not matter here.
	for (let e in counters('try')) {
		let mac = e[0].concat[0], mark = e[0].concat[1], ip = e[0].concat[2], kind = null; for (let k, n in KINDS) if (n == mark) kind = k;
		if (mark >= 1000) add(now * 1000, mac, ipOf[mac] ?? '', ip, 's', '' + (mark - 1000), 1);
		else if (kind == 'doh') add(now * 1000, mac, ipOf[mac] ?? '', ip, 's', 'doh', 1);
		else if (kind) vpn[mac + '|' + kind] = [ mac, kind, 1 ]; // one attempt per round, however often the app repeats its packet
	}
	system('nft flush set inet rmon try 2>/dev/null');

	// Byte counters only grow, so the difference to the last round is what was used. A smaller number means the counter started again.
	const used = (set, macOf, i) => {
		let last = state[set] ?? {}, cur = {};
		for (let e in counters(set)) {
			let key = e[0], b = e[1].bytes ?? 0, d = b - (last[key] ?? 0), mac = macOf(key); cur[key] = b; if (d < 0) d = b;
			if (mac && d > 0) (use[mac] ??= [ 0, 0 ])[i] += d;
		}
		state[set] = cur;
	};
	used('down', (ip) => near[ip]?.[0], 0); used('up', (mac) => mac, 1);

	// Wi-Fi clients from OpenWrt's ubus API count as online even when idle.
	for (let o in split(sh('ubus list "hostapd.*" 2>/dev/null') ?? '', '\n')) {
		if (!match(o, /^hostapd\.[A-Za-z0-9_.-]+$/)) continue;
		for (let m, v in json(sh('ubus call ' + o + ' get_clients') ?? '{}').clients) use[lc(m)] ??= [ 0, 0 ];
	}
	let log = sort(values(rows), (a, b) => a[0] - b[0]);
	if (length(log) > MAX_ROWS) { // the rest goes with the next report
		let f = ''; for (let r in slice(log, MAX_ROWS)) for (let i = 0; i < min(r[6], 50); i++) f += join('\t', slice(r, 0, 6)) + '\n';
		writefile(CAP + '.new', f + (readfile(CAP) ?? '')); rename(CAP + '.new', CAP);
		log = slice(log, 0, MAX_ROWS);
	}
	return { batch: now + '-' + substr(replace(readfile('/proc/sys/kernel/random/uuid') ?? '', /[^a-f0-9]/g, ''), 0, 8), log, vpn: values(vpn), usage: map(keys(use), (m) => [ m, ipOf[m] ?? '', nameOf[m] ?? '', use[m][0], use[m][1] ]) };
}
function send(rep, policy) {
	let body = DIR + '/body', answer = DIR + '/answer'; unlink(answer);
	writefile(body, sprintf('%J', { ...rep, key: c.KEY, now: time() * 1000, policy: policy?.id ?? '' }));
	let rc = system([ 'uclient-fetch', '-q', '-T', '20', '-O', answer, '--post-file=' + body, c.URL + '/api/monitor/router/sync' ]); unlink(body);
	let a = rc == 0 ? load(answer) : null; unlink(answer);
	return a?.ok ? a : null;
}

// ---------- 2. what the vault wants ----------
function active(policy) {
	let m = ((now + TZ) % 86400) / 60, min = (s) => { let p = split(s, ':'); return +p[0] * 60 + +p[1]; };
	let on = filter(policy.rules, (r) => { if (!r.from) return true; let a = min(r.from), b = min(r.to); return a < b ? m >= a && m < b : m >= a || m < b; });
	// A site name cannot be read in QUIC, so a device with a site rule must use HTTPS.
	let quic = false, named = filter(on, (r) => length(r.domains));
	if ('quic' in policy.on || policy.strict || length(policy.vpnDomains) || length(policy.dohDomains) || length(filter(named, (r) => r.macs == null))) quic = true;
	else if (length(named)) { quic = []; for (let r in named) for (let x in r.macs) if (!(x in quic)) push(quic, x); }
	return { rules: on, on: policy.on, strict: policy.strict, vpnDomains: policy.vpnDomains, dohDomains: policy.dohDomains, quic };
}

const MAC = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/, NAME = /^(\*\.)?[a-z0-9_-]+(\.[a-z0-9_-]+)+$/, CIDR = /^[0-9.]+(\/[0-9]+)?$/;
const from = (macs) => macs == null ? '' : 'ether saddr { ' + join(', ', macs) + ' } ';
function nftRules(a) {
	let o = [ 'flush chain inet rmon rules', 'flush chain inet rmon protect', 'flush chain inet rmon dns', 'flush set inet rmon off' ], on = {}; for (let k in a.on) on[k] = true;
	const rule = (chain, s) => push(o, 'add rule inet rmon ' + chain + ' ' + s), no = (s) => rule('protect', s + ' goto refuse'), hit = (kind, s) => rule('protect', s + ' meta mark set ' + KINDS[kind] + ' goto hit');
	for (let r in a.rules) {
		if (r.all) push(o, 'add element inet rmon off { ' + join(', ', r.macs) + ' }');
		if (length(r.cidrs)) rule('rules', from(r.macs) + 'ip daddr { ' + join(', ', r.cidrs) + ' } meta mark set ' + (1000 + +r.id) + ' goto hit');
	}
	if (on.ipv6) no('meta nfproto ipv6');
	if (on.wireguard) { hit('wireguard', 'udp dport 51820'); hit('wireguard', 'udp length 156 @th,64,32 0x01000000'); } // handshake: type 1, 148 bytes
	if (on.openvpn) {
		hit('openvpn', 'udp dport 1194'); hit('openvpn', 'tcp dport 1194');
		hit('openvpn', 'ct original packets < 3 udp length { 22, 50, 62, 94 } @th,64,8 0x38'); // first packet: without key, or with tls-auth / tls-crypt
		for (let h in [ [ 5, 160 ], [ 8, 256 ] ]) hit('openvpn', 'ct original packets < 6 tcp doff ' + h[0] + ' @th,' + h[1] + ',24 { 0x000e38, 0x002a38, 0x003638, 0x005638 }'); // the same over TCP on any port
	}
	if (on.ipsec) { hit('ipsec', 'udp dport { 500, 4500 }'); hit('ipsec', 'meta l4proto { esp, ah }'); }
	if (on.l2tp) hit('l2tp', 'udp dport 1701');
	if (on.pptp) { hit('pptp', 'tcp dport 1723'); hit('pptp', 'meta l4proto gre'); }
	if (on.proxy) { hit('proxy', 'tcp dport { 1080, 3128, 8118, 8388 }'); hit('proxy', 'udp dport { 1080, 8388 }'); }
	if (on.tor) { hit('tor', 'tcp dport { 9001, 9030, 9040, 9050, 9051, 9150, 9151 }'); hit('tor', 'ct state new ip daddr @tor4'); }
	if (on.vpnServices) hit('vpnServices', 'ct state new ' + (c.VPN_LIST_WEB == '1' ? '' : 'meta l4proto . th dport != { tcp . 80, tcp . 443 } ') + 'ip daddr & 255.255.255.0 @vpn4');
	if (on.doh) hit('doh', 'ct state new tcp dport 443 ip daddr @doh4');
	if (on.dot) { no('tcp dport 853'); no('udp dport 853'); }
	if (a.quic === true) no('udp dport 443'); else if (a.quic) no(from(a.quic) + 'udp dport 443');
	if (a.strict) { rule('protect', 'tcp dport { 80, 443 } accept'); rule('protect', 'udp dport 123 accept'); rule('protect', 'icmp type echo-request accept'); rule('protect', 'goto refuse'); }
	if (on.dns || a.strict) for (let p in [ 'udp', 'tcp' ]) rule('dns', 'iifname "' + c.LAN + '" ' + p + ' dport 53 redirect to :53');
	return join('\n', o) + '\n';
}
// Site names: nftables cannot search text, so this part uses the "string" match of iptables-nft. Only packets 2 to 5 of a connection are searched.
function nameRules(a) {
	let chains = [ ':rmon - [0:0]', ':rmon_no - [0:0]' ], o = [ '-A rmon_no -p tcp -j REJECT --reject-with tcp-reset' ], n = 0;
	const put = (macs, domains) => {
		if (!length(domains)) return; let ch = 'rmon_' + n++; push(chains, ':' + ch + ' - [0:0]');
		const find = (port, s) => push(o, '-A ' + ch + ' -p tcp --dport ' + port + ' -m string --algo bm --icase --hex-string "' + s + '" -j rmon_no');
		for (let d in domains) {
			let wild = substr(d, 0, 2) == '*.'; if (wild) d = substr(d, 2);
			find(443, '|2e|' + d); find(80, '|2e|' + d + '|0d0a|');
			if (!wild) { find(443, sprintf('|%04x|', length(d)) + d); find(80, 'Host: ' + d + '|0d0a|'); } // two length bytes in front of the name, so x.com does not match netflix.com
		}
		for (let m in macs ?? [ null ]) push(o, '-A rmon ' + (m ? '-m mac --mac-source ' + m + ' ' : '') + '-j ' + ch);
	};
	for (let r in a.rules) put(r.macs, r.domains);
	put(null, a.vpnDomains); put(null, a.dohDomains);
	return '*filter\n' + join('\n', [ ...chains, ...o ]) + '\nCOMMIT\n';
}
function apply(a, base) {
	let f = DIR + '/rules.nft'; writefile(f, base + nftRules(a));
	if (system('nft -f ' + f + ' 2>' + DIR + '/nft.err') != 0) { note('firewall rules not loaded, the old ones stay: ' + substr(readfile(DIR + '/nft.err'), 0, 200)); return false; }
	let names = nameRules(a), ok = true; writefile(DIR + '/names', names);
	for (let ipt in [ 'iptables-nft', 'ip6tables-nft' ]) {
		if (!stat('/usr/sbin/' + ipt)) { if (ipt == 'iptables-nft' && index(names, '--hex-string') > 0) { note('iptables-nft is missing: site rules are not active'); ok = false; } continue; }
		for (let port in [ 80, 443 ]) {
			let hook = 'FORWARD -i ' + c.LAN + ' -p tcp --dport ' + port + ' -m connbytes --connbytes 2:5 --connbytes-dir original --connbytes-mode packets -j rmon';
			system(ipt + ' -N rmon 2>/dev/null; ' + ipt + ' -C ' + hook + ' 2>/dev/null || ' + ipt + ' -A ' + hook);
		}
		if (system(ipt + '-restore -n < ' + DIR + '/names 2>' + DIR + '/nft.err') != 0) { note('site rules not loaded (' + ipt + '): ' + substr(readfile(DIR + '/nft.err'), 0, 200)); ok = false; }
	}
	return ok;
}
// The policy comes from our own vault over HTTPS. It is still checked here, because its text ends up in firewall commands.
function clean(p) {
	const list = (l, re) => filter(l ?? [], (s) => type(s) == 'string' && match(s, re));
	let rules = [];
	for (let r in p?.rules) {
		let macs = r.macs == null ? null : list(r.macs, MAC); if (!match(r.id, /^[0-9]{1,9}$/) || (macs && !length(macs)) || (r.all && !macs)) continue;
		push(rules, { id: r.id, all: !!r.all, macs, domains: list(r.domains, NAME), cidrs: list(r.cidrs, CIDR), ...(match(r.from ?? '', /^[0-9]{2}:[0-9]{2}$/) && match(r.to ?? '', /^[0-9]{2}:[0-9]{2}$/) ? { from: r.from, to: r.to } : {}) });
	}
	return { id: p?.id ?? '', rules, on: list(p?.on, /^[a-zA-Z0-9]+$/), strict: !!p?.strict, vpnDomains: list(p?.vpnDomains, NAME), dohDomains: list(p?.dohDomains, NAME) };
}

// ---------- the round ----------
let state = load(STATE) ?? {}, policy = load(POLICY), base = replace(readfile(HOME + '/rmon.nft'), /%LAN%/g, c.LAN);
const enforce = () => {
	let want = !!policy?.logging, F = '/etc/rmon/logging';
	if (want != !!stat(F)) { if (want) { mkdir('/etc/rmon'); writefile(F, ''); } else unlink(F); system('/etc/init.d/rmon reload >/dev/null 2>&1'); if (!want) system('killall tcpdump 2>/dev/null'); }
	let a = active(clean(policy)), key = sprintf('%J', a);
	if (state.applied == key && stat(ACTIVE) && system('nft list chain inet rmon forward >/dev/null 2>&1') == 0) return;
	save(ACTIVE, a); state.applied = apply(a, base) ? key : null; // null = try again in the next round
};
enforce(); // first, so that a reboot without internet still brings the rules back
// Under 3 MB free: no report in this round, the rules stay active
if (+(match(readfile('/proc/meminfo') ?? '', /MemAvailable: +([0-9]+)/)?.[1] ?? 9999) < 3000) { save(STATE, state); exit(0); }
if (c.URL && c.KEY) {
	let rep = load(PENDING); // a report that got no answer is sent again under the same number, the vault stores it once
	if (!rep) { rep = report(state); save(PENDING, rep); }
	if (!policy?.logging) rep.log = [];
	let a = send(rep, policy);
	if (a) {
		unlink(PENDING);
		if (a.policy) { policy = a.policy; mkdir('/etc/rmon'); save(POLICY, policy); enforce(); }
	}
	if (!!a != !state.offline) { note(a ? 'connected to the vault' : 'the vault cannot be reached or refused the key'); state.offline = !a; }
}
else if (!state.nokey) { note('no URL or KEY: run the Network Control installer first'); state.nokey = true; }
save(STATE, state);
