// Router Monitor: settings and small helpers shared by capture.uc and sync.uc.
'use strict';
import { readfile, writefile, rename } from 'fs';

export const DIR = '/tmp/rmon', CAP = DIR + '/cap', ACTIVE = DIR + '/active.json';

// KEY='value' lines. /etc/netctl/config (URL and KEY) is written by the Network Control installer, /etc/rmon/config by install.sh.
export function config() {
	let c = { LAN: 'br-lan', INTERVAL: '10', VPN_LIST_WEB: '0' };
	for (let f in [ '/etc/netctl/config', '/etc/rmon/config' ])
		for (let l in split(readfile(f) ?? '', '\n')) {
			let m = match(l, /^([A-Z_]+)=['"]?([^'"]*)['"]?$/);
			if (m) c[m[1]] = m[2];
		}
	if (!match(c.LAN, /^[a-zA-Z0-9_.-]{1,15}$/)) c.LAN = 'br-lan';
	return c;
};
export function load(path) {
	try { return json(readfile(path)); } catch (e) { return null; }
};
// Written next to the target and then renamed, so a reader never sees half a file.
export function save(path, data) {
	writefile(path + '.new', type(data) == 'string' ? data : sprintf('%J', data));
	rename(path + '.new', path);
};
