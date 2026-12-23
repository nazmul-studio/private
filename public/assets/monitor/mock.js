// MockProvider: realistic demo data in the browser, so the section works without a router. Nothing is sent or saved: a reload starts again.
import { appOf } from './apps.js';
import { DEFAULT_PROTECTION, PROTECTION_SWITCHES } from './contracts.js';
import { buildUsers, decide, isRandomMac, matchesFilter, protectionDetail, ruleDetail, ruleName, sameRule, validProtection, validRule } from './rules.js';

const DAY = 86400e3;
// [mac, ip, hostname, customer]
const DEVICES = [
  ['3c:06:30:11:20:01', '192.168.1.101', 'Rahim-iPhone', 'Rahim Uddin'], ['a4:83:e7:11:20:02', '192.168.1.102', 'Rahim-Laptop', 'Rahim Uddin'],
  ['8c:85:90:11:20:03', '192.168.1.103', 'Galaxy-A54', 'Sumaiya Akter'], ['50:ec:50:11:20:04', '192.168.1.104', 'Redmi-Note-12', 'Karim Mia'],
  ['da:a1:19:11:20:05', '192.168.1.105', 'Pixel-7', 'Karim Mia'], ['f0:18:98:11:20:06', '192.168.1.106', 'DESKTOP-7QK2', 'Tanvir Hasan'],
  ['64:16:66:11:20:07', '192.168.1.107', 'Android-TV', 'Office'], ['b8:27:eb:11:20:08', '192.168.1.108', 'printer', 'Office'],
  ['f6:2b:7c:11:20:09', '192.168.1.109', '', null], ['98:09:cf:11:20:0a', '192.168.1.110', 'vivo-Y21', null],
];
// [domain, protocol, weight]
const SITES = [
  ['rr3---sn-npoe7nez.googlevideo.com', 'HTTPS', 9], ['www.youtube.com', 'HTTPS', 6], ['i.ytimg.com', 'QUIC', 4], ['graph.facebook.com', 'HTTPS', 8], ['scontent.fdac5-1.fna.fbcdn.net', 'HTTPS', 8],
  ['edge-mqtt.facebook.com', 'HTTPS', 5], ['i.instagram.com', 'HTTPS', 5], ['v16-webapp.tiktokcdn.com', 'HTTPS', 6], ['api16-normal.tiktokv.com', 'HTTPS', 4], ['mmg.whatsapp.net', 'HTTPS', 6],
  ['ff.garena.com', 'HTTPS', 4], ['freefiremobile-a.akamaihd.net', 'HTTPS', 3], ['cloud.pubgmobile.com', 'HTTPS', 2], ['web.telegram.org', 'HTTPS', 2], ['www.google.com', 'QUIC', 7], ['fonts.gstatic.com', 'HTTPS', 4],
  ['www.prothomalo.com', 'HTTPS', 3], ['bdnews24.com', 'HTTPS', 2], ['connectivitycheck.gstatic.com', 'HTTP', 3], ['detectportal.firefox.com', 'HTTP', 1], ['api.netflix.com', 'HTTPS', 2], ['gateway.discord.gg', 'HTTPS', 2],
  ['api.nordvpn.com', 'HTTPS', 1], ['www.daraz.com.bd', 'HTTPS', 2], ['github.com', 'HTTPS', 2], ['dns.google', 'HTTPS', 1], ['open.spotify.com', 'HTTPS', 2],
];
const VPN = PROTECTION_SWITCHES.filter((s) => s.vpn).map((s) => s.id);
const wait = (ms, signal) => new Promise((res) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); signal?.removeEventListener('abort', done); res(); } signal?.addEventListener('abort', done); });
const fail = (error, field) => Object.assign(new Error(error), { error, field });
const copy = (v) => structuredClone(v);

/** @returns {{provider: import('./contracts.js').RouterMonitorProvider, directory: import('./contracts.js').UserDirectory}} */
export function createMock({ seed = 7, now = Date.now(), pace = 900 } = {}) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const total = SITES.reduce((a, x) => a + x[2], 0);
  const site = () => { let n = rnd() * total; return SITES.find((x) => (n -= x[2]) < 0) ?? SITES[0]; };

  const customers = [...new Set(DEVICES.map((d) => d[3]).filter(Boolean))].map((name, i) => ({ id: i + 1, name }));
  const owned = DEVICES.filter((d) => d[3]).map((d) => ({ mac: d[0], customer_id: customers.find((c) => c.name === d[3]).id }));
  const names = new Map(); // names typed in this section, on top of the customer list
  let protection = { ...DEFAULT_PROTECTION, enabled: true }, seq = 0, logSeq = 0, dir;
  const reindex = () => { dir = buildUsers({ customers, devices: owned, names: [...names].map(([mac, name]) => ({ mac, name })) }); };
  reindex();
  const rules = [], audit = [], attempts = new Map(), logs = [];

  const userOf = (mac) => dir.byMac.get(mac) ?? null, users = () => dir.users;
  const note = (action, target, detail = '', at = Date.now()) => audit.unshift({ id: String(audit.length + 1), at, actor: 'Owner (demo)', action, target, detail });
  const attempt = (mac, kind, at) => {
    const key = `${new Date(at + 6 * 3600e3).toISOString().slice(0, 10)}|${mac}|${kind}`, a = attempts.get(key);
    if (a) { a.count++; a.lastAt = Math.max(a.lastAt, at); a.firstAt = Math.min(a.firstAt, at); } else attempts.set(key, { id: key, kind, mac, count: 1, firstAt: at, lastAt: at });
  };
  function entry(at) {
    const [mac, ip] = pick(DEVICES), [domain, protocol] = site(), app = appOf(domain), u = userOf(mac);
    let ruleId = decide(rules, { mac, userId: u?.id ?? null, domain }, at)?.id;
    if (!ruleId && protection.enabled) {
      if (protection.quic && protocol === 'QUIC') ruleId = 'quic';
      else if (protection.vpnServices && app?.category === 'vpn') ruleId = 'vpnServices';
      else if (protection.doh && domain === 'dns.google') ruleId = 'doh';
    }
    if (ruleId === 'vpnServices') attempt(mac, 'vpnServices', at);
    return { id: `m${++logSeq}`, timestamp: at, userName: u?.name ?? null, deviceIp: ip, mac, domain, app: app?.id ?? null, category: app?.category ?? null, protocol, action: ruleId ? 'blocked' : 'allowed', ...(ruleId ? { ruleId } : {}), hits: 1 + Math.floor(rnd() * 4) };
  }
  const add = (input, at = Date.now()) => { const r = { ...input, id: String(++seq), createdAt: at, updatedAt: at }; rules.push(r); return r; };

  // Starting state: three rules, a day of history, one device that keeps trying VPNs.
  add({ type: 'domain', target: '*.garena.com', scope: { kind: 'all', id: null }, schedule: null, enabled: true }, now - 3 * DAY);
  add({ type: 'app', target: 'tiktok', scope: { kind: 'user', id: 'c:2' }, schedule: { from: '22:00', to: '06:00' }, enabled: true }, now - 2 * DAY);
  add({ type: 'category', target: 'gaming', scope: { kind: 'device', id: DEVICES[4][0] }, schedule: null, enabled: false }, now - DAY);
  note('rule_add', '*.garena.com', ruleDetail(rules[0], dir.users), now - 3 * DAY); note('protection', protectionDetail({ quic: true }), '', now - DAY);
  for (let i = 1500; i > 0; i--) logs.push(entry(now - Math.floor((i / 1500) * DAY)));
  for (let i = 0; i < 9; i++) attempt(DEVICES[3][0], i % 3 ? 'wireguard' : 'openvpn', now - i * 41 * 60e3);
  attempt(DEVICES[8][0], 'tor', now - 3 * 3600e3);

  const filterMacs = (f) => (f.user ? users().find((u) => u.id === f.user)?.macs ?? [] : null);
  const today = () => { const t = Date.now() + 6 * 3600e3; return t - (t % DAY) - 6 * 3600e3; };

  return {
    provider: {
      async *streamLogs(filter, signal) {
        while (!signal?.aborted) {
          await wait(pace * (0.4 + rnd() * 1.2), signal);
          if (signal?.aborted) return;
          const e = entry(Date.now()); logs.push(e); if (logs.length > 6000) logs.shift();
          if (rnd() < 0.02 && protection.enabled) { const k = pick(VPN); if (protection[k]) attempt(DEVICES[3][0], k, e.timestamp); }
          if (matchesFilter(e, filter, filterMacs(filter))) yield copy(e);
        }
      },
      async getLogs(filter, { before = null, limit = 100 } = {}) {
        const macs = filterMacs(filter), out = [];
        for (let i = (before ? logs.findIndex((e) => e.id === before) : logs.length) - 1; i >= 0; i--) {
          const e = logs[i]; if (!matchesFilter(e, filter, macs)) continue;
          out.push({ ...copy(e), userName: userOf(e.mac)?.name ?? null });
          if (out.length === limit) return { entries: out, next: i > 0 ? e.id : null };
        }
        return { entries: out, next: null };
      },
      async getDevices() {
        return DEVICES.map(([mac, ip, hostname], i) => {
          const u = userOf(mac);
          return { mac, userName: u?.name ?? null, userId: u?.id ?? null, nameSource: u ? (u.own ? 'monitor' : 'customer') : null, ip, hostname, online: i !== 7 && i !== 9, lastSeen: i === 7 ? now - 5 * 3600e3 : i === 9 ? now - 2 * DAY : Date.now(), bytesDown: (i * 137 + 90) * 7e6, bytesUp: (i * 53 + 20) * 1e6, randomMac: isRandomMac(mac), billingBlocked: i === 9 };
        });
      },
      async getRules() { return copy(rules); },
      async addRule(input) {
        const r = validRule(input); if (r.bad) throw fail('invalid', r.bad);
        if (rules.some((x) => sameRule(x, r.v))) throw fail('duplicate');
        const saved = add(r.v); note('rule_add', ruleName(saved), ruleDetail(saved, dir.users)); return copy(saved);
      },
      async updateRule(id, patch) {
        const i = rules.findIndex((r) => r.id === id); if (i < 0) throw fail('not_found');
        const r = validRule({ ...rules[i], ...patch }); if (r.bad) throw fail('invalid', r.bad);
        rules[i] = { ...rules[i], ...r.v, updatedAt: Date.now() }; note('rule_edit', ruleName(rules[i]), ruleDetail(rules[i], dir.users)); return copy(rules[i]);
      },
      async deleteRule(id) { const i = rules.findIndex((r) => r.id === id); if (i < 0) throw fail('not_found'); const [r] = rules.splice(i, 1); note('rule_delete', ruleName(r), ruleDetail(r, dir.users)); },
      async getProtectionSettings() { return copy(protection); },
      async updateProtectionSettings(patch) {
        const r = validProtection(patch); if (r.bad) throw fail('invalid', r.bad);
        protection = { ...protection, ...r.v }; note('protection', protectionDetail(r.v)); return copy(protection);
      },
      async getVpnAttempts() { return [...attempts.values()].map((a) => ({ ...a, userName: userOf(a.mac)?.name ?? null })).sort((a, b) => b.lastAt - a.lastAt); },
      async getAudit() { return copy(audit); },
      async getOverview() {
        const from = today(), day = logs.filter((e) => e.timestamp >= from), hour = Math.floor(Date.now() / 3600e3), sum = (list) => list.reduce((a, e) => a + (e.hits ?? 1), 0);
        const top = (key) => { const m = new Map(); for (const e of day) { const k = key(e); if (k) m.set(k, (m.get(k) ?? 0) + (e.hits ?? 1)); } return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8); };
        const devices = await this.getDevices(), byHour = Array.from({ length: 24 }, (_, i) => ({ hour: hour - 23 + i, allowed: 0, blocked: 0 }));
        for (const e of logs) { const h = byHour[Math.floor(e.timestamp / 3600e3) - hour + 23]; if (h) h[e.action] += e.hits ?? 1; }
        return { activeDevices: devices.filter((d) => d.online).length, totalDevices: devices.length, requestsToday: sum(day), blockedToday: sum(day.filter((e) => e.action === 'blocked')), vpnAttemptsToday: [...attempts.values()].filter((a) => a.lastAt >= from).reduce((n, a) => n + a.count, 0), topDomains: top((e) => e.domain), topApps: top((e) => e.app), hours: byHour };
      },
      async getStatus() { return { provider: 'mock', retentionDays: 30, agentLast: Date.now() }; },
    },
    directory: {
      async resolveUser(mac) { return userOf(mac)?.name ?? null; },
      async listUsers() { return copy(users()); },
      async setUserName(mac, name) { const n = String(name).trim().slice(0, 60); if (n) names.set(mac, n); else names.delete(mac); reindex(); note('name', mac, n || 'Network Control name'); },
    },
  };
}
