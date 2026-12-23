#!/usr/bin/ucode
// Router Monitor: reads site names from the first packet of each connection (TLS server name, HTTP Host) and the server address of QUIC.
// tcpdump passes on only those packets, so downloads and uploads cost nothing here. DNS is never read. Lines go to /tmp/rmon/cap (RAM).
// This file only reads. Blocking is done by the kernel rules that sync.uc writes; the same rules are used here to fill in "blocked by".
'use strict';
import { popen, open, stat } from 'fs';
import { CAP, ACTIVE, config, load } from './common.uc';

const OFF = '((tcp[12] & 0xf0) >> 2)', MAX_CAP = 524288;
const FILTER = '(tcp dst port 443 and (tcp[' + OFF + '] = 0x16 or (tcp[13] & 8 != 0 and tcp[' + OFF + '] != 0x17 and tcp[' + OFF + '] != 0x14 and tcp[' + OFF + '] != 0x15)))' + // ClientHello, or the second half of one
	' or (tcp dst port 80 and (tcp[' + OFF + ':4] = 0x47455420 or tcp[' + OFF + ':4] = 0x504f5354 or tcp[' + OFF + ':4] = 0x48454144))' + // GET, POST, HEAD
	' or (udp dst port 443 and udp[4:2] > 1100 and udp[8] & 0xc0 = 0xc0)'; // QUIC first packet

const u16 = (s, i) => (ord(s, i) << 8) | ord(s, i + 1);
const ip4 = (s, i) => sprintf('%d.%d.%d.%d', ord(s, i), ord(s, i + 1), ord(s, i + 2), ord(s, i + 3));
const local = (ip) => !!match(ip, /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/);

// Server name of a TLS ClientHello. null = more bytes are needed, '' = no name.
function sni(s) {
	let n = length(s), p = 43;
	if (n < 5) return null;
	if (ord(s, 5) != 1) return '';
	p += 1 + (ord(s, p) ?? 0); if (p + 2 > n) return null;
	p += 2 + u16(s, p); if (p + 1 > n) return null;
	p += 1 + ord(s, p); if (p + 2 > n) return null;
	let end = p + 2 + u16(s, p); p += 2;
	while (p + 4 <= end) {
		if (p + 4 > n) return null;
		let t = u16(s, p), l = u16(s, p + 2); p += 4;
		if (t == 0) return p + l > n ? null : substr(s, p + 5, u16(s, p + 3));
		p += l;
	}
	return '';
}
function httpHost(s) {
	let m = match(s, /\r\nhost:[ \t]*([^\r\n]+)\r\n/i);
	return m ? replace(m[1], /:[0-9]+$/, '') : '';
}

// ---------- which rule blocks this name ----------
let exact, sub, quicFor, stamp = 0, checked = 0;
function reload() {
	let t = time(); if (t == checked) return; checked = t;
	let m = stat(ACTIVE)?.mtime ?? 0; if (m == stamp && exact) return; stamp = m;
	exact = {}; sub = {}; quicFor = false;
	let a = load(ACTIVE), n = 0;
	const put = (list, id, macs) => {
		for (let d in list) {
			let wild = substr(d, 0, 2) == '*.'; if (wild) d = substr(d, 2);
			let r = { n, id, macs };
			push(sub[d] ??= [], r); if (!wild) push(exact[d] ??= [], r);
		}
		n++;
	};
	for (let r in a?.rules) put(r.domains, r.id, r.macs);
	put(a?.vpnDomains, 'vpnServices', null); put(a?.dohDomains, 'doh', null);
	quicFor = a?.quic ?? false; // true = everybody, or a list of devices
}
function ruleFor(mac, host) {
	let best = null, d = host;
	const see = (l) => { for (let r in l) if ((!best || r.n < best.n) && (r.macs == null || mac in r.macs)) best = r; };
	see(exact[d]);
	for (let i = index(d, '.'); i >= 0; i = index(d, '.')) { d = substr(d, i + 1); see(sub[d]); }
	return best?.id ?? '';
}

function write(t, mac, ip, host, proto) {
	host = lc(host);
	if (!match(host, /^[a-z0-9_.:-]+$/) || length(host) > 253) return;
	reload();
	let rule = proto != 'q' ? ruleFor(mac, host) : quicFor === true || (quicFor && mac in quicFor) ? 'quic' : '';
	if ((stat(CAP)?.size ?? 0) > MAX_CAP) return; // the vault cannot be reached: keep the oldest part, protect the RAM
	let f = open(CAP, 'a'); if (!f) return;
	f.write(join('\t', [ t, mac, ip, host, proto, rule ]) + '\n'); f.close();
}

// The name inside QUIC is encrypted. A device that is refused QUIC opens the same server again over HTTPS, where the name can be read, so a QUIC
// entry waits a few seconds for that name. Only names seen from the same device count: one server address can hold many sites.
const WAIT = 5000;
let names = {}, known = 0, held = [];
function learn(ip, dst, name) {
	let k = ip + ' ' + dst;
	if (!(k in names) && ++known > 1000) { names = {}; known = 1; }
	names[k] = name;
}
function release(now) {
	while (length(held) && (held[0][0] + WAIT < now || length(held) > 300)) {
		let h = shift(held);
		write(h[0], h[1], h[2], names[h[2] + ' ' + h[3]] ?? h[3], 'q');
	}
}

let halves = {}, count = 0; // ClientHellos waiting for their second packet
function tcp(t, mac, ip, dst, s, p, end) {
	let port = u16(s, p + 2), data = p + ((ord(s, p + 12) >> 4) << 2);
	if (data >= end) return;
	let d = substr(s, data, end - data);
	if (port == 80) { let h = httpHost(d); if (h) write(t, mac, ip, h, 'h'); return; }
	let key = ip + ' ' + u16(s, p) + ' ' + dst, seq = (u16(s, p + 4) << 16) | u16(s, p + 6), half = halves[key];
	if (half) {
		if (half.next != seq) return;
		d = half.d + d; delete halves[key]; count--;
	}
	else if (ord(d, 0) != 0x16) return; // tail of an upload
	let name = sni(d);
	if (name == null && length(d) < 8192) {
		if (count > 200) { halves = {}; count = 0; }
		halves[key] = { d, next: (seq + (end - data)) & 0xffffffff }; count++;
		return;
	}
	if (name) learn(ip, dst, name);
	write(t, mac, ip, name || dst, 's');
}

const c = config();
let p = popen('exec tcpdump -i ' + c.LAN + ' -p -n -U -s 4096 -B 512 -w - ' + "'" + FILTER + "' 2>/dev/null", 'r');
let head = p.read(24);
if (length(head) != 24) { warn('rmon: tcpdump did not start\n'); exit(1); }
const little = ord(head, 0) == 0xd4;
const u32 = (s, i) => little ? ord(s, i) | (ord(s, i + 1) << 8) | (ord(s, i + 2) << 16) | (ord(s, i + 3) << 24) : (u16(s, i) << 16) | u16(s, i + 2);

while (true) {
	let h = p.read(16); if (length(h) != 16) break;
	let n = u32(h, 8), s = p.read(n); if (length(s) != n) break;
	if (n < 34 || u16(s, 12) != 0x0800) continue; // IPv4 only
	let l = 14 + ((ord(s, 14) & 15) << 2), end = min(n, 14 + u16(s, 16)), ip = ip4(s, 26), dst = ip4(s, 30);
	if (!local(ip) || local(dst)) continue; // only from the home network to the internet
	let t = u32(h, 0) * 1000 + u32(h, 4) / 1000, mac = sprintf('%02x:%02x:%02x:%02x:%02x:%02x', ord(s, 6), ord(s, 7), ord(s, 8), ord(s, 9), ord(s, 10), ord(s, 11));
	if (ord(s, 23) == 17) push(held, [ t, mac, ip, dst ]); else tcp(t, mac, ip, dst, s, l, end);
	release(t);
}
p.close(); exit(1); // procd starts it again
// capture.uc v2
