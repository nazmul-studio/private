// HttpProvider: the vault's own API (/api/monitor/*, src/monitor.ts). Live entries come over Server-Sent Events; if that fails it polls instead.
import { matchesFilter } from './rules.js';

const POLL_MS = 6000;
const wait = (ms, signal) => new Promise((res) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); signal.removeEventListener('abort', done); res(); } signal.addEventListener('abort', done); });

/** @returns {{provider: import('./contracts.js').RouterMonitorProvider, directory: import('./contracts.js').UserDirectory}} */
export function createHttp({ base = '/api/monitor', csrf = '' } = {}) {
  async function call(path, method = 'GET', body) {
    const r = await fetch(base + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': csrf }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401 || r.status === 423) { location.href = '/'; throw new Error('auth'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'error'), { error: j.error || 'error', field: j.field, status: r.status });
    return j;
  }
  const query = (f, extra = {}) => { const q = new URLSearchParams(); for (const [k, v] of Object.entries({ ...f, ...extra })) if (v !== undefined && v !== null && v !== '') q.set(k, v); return q.toString() ? '?' + q : ''; };
  const directory = {
    async resolveUser(mac) { return (await directory.listUsers()).find((u) => u.macs.includes(mac))?.name ?? null; },
    async listUsers() { return (await call('/users')).users; },
    async setUserName(mac, name) { await call(`/devices/${encodeURIComponent(mac)}`, 'PUT', { name }); },
  };
  const provider = {
    async *streamLogs(filter, signal) {
      const macs = filter.user ? (await directory.listUsers()).find((u) => u.id === filter.user)?.macs ?? [] : null;
      const queue = []; let wake = () => {}, dead = false, last = '';
      const es = new EventSource(`${base}/logs/stream`);
      es.onmessage = (e) => { try { queue.push(...JSON.parse(e.data)); if (e.lastEventId) last = e.lastEventId; } catch { /* a malformed event is skipped */ } wake(); };
      // The server ends each stream after two minutes and the browser reconnects by itself. CLOSED means it gave up (for example a proxy that blocks SSE).
      es.onerror = () => { if (es.readyState === EventSource.CLOSED) { dead = true; wake(); } };
      const stop = () => { es.close(); wake(); };
      signal.addEventListener('abort', stop);
      try {
        while (!signal.aborted) {
          if (!queue.length && dead) { const r = await call('/logs/tail' + query({ after: last })); last = r.last; queue.push(...r.entries); if (!queue.length) { await wait(POLL_MS, signal); continue; } }
          if (!queue.length) { await new Promise((res) => { wake = res; }); continue; }
          const e = queue.shift(); if (matchesFilter(e, filter, macs)) yield e;
        }
      } finally { signal.removeEventListener('abort', stop); es.close(); }
    },
    getLogs: (filter, { before = null, limit = 100 } = {}) => call('/logs' + query(filter, { before, limit })),
    getDevices: async () => (await call('/devices')).devices,
    getRules: async () => (await call('/rules')).rules,
    addRule: async (rule) => (await call('/rules', 'POST', rule)).rule,
    updateRule: async (id, patch) => (await call(`/rules/${encodeURIComponent(id)}`, 'PATCH', patch)).rule,
    deleteRule: async (id) => { await call(`/rules/${encodeURIComponent(id)}`, 'DELETE'); },
    getProtectionSettings: async () => (await call('/protection')).settings,
    updateProtectionSettings: async (patch) => (await call('/protection', 'PUT', patch)).settings,
    getVpnAttempts: async () => (await call('/vpn-attempts')).attempts,
    getAudit: async () => (await call('/audit')).audit,
    getOverview: () => call('/overview'),
    getStatus: () => call('/status'),
  };
  return { provider, directory };
}
