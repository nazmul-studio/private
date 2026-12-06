/** PRIVATE AI — shared view helpers (icons, status, empty states). Markup only; no inline styles or handlers (CSP). */
import { esc } from '../markdown.js';
export { esc };

const S = (d, c = 'pai-i') => `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const P = {
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  rules: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  model: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M1 9h3M1 15h3M20 9h3M20 15h3"/>',
  privacy: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  usage: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M5 12h13M13 6l6 6-6 6"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
  regen: '<path d="M20 11a8 8 0 0 0-14.6-4.5L3 9M3 4v5h5M4 13a8 8 0 0 0 14.6 4.5L21 15M21 20v-5h-5"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
  bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
};
export const ic = (n, c) => S(P[n] || '', c);

/** Brand mark: two offset rounded squares, no gradients. */
export const mark = (size = '') => `<span class="pai-mark ${size}" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><rect x="5" y="5" width="15" height="15" rx="4.5" stroke="currentColor" stroke-width="2"/><rect x="12" y="12" width="15" height="15" rx="4.5" class="pai-mark-fill"/></svg></span>`;

export const STATUS_TEXT = { checking: 'Checking…', connected: 'Connected', disconnected: 'Not connected', error: 'Connection error' };
export const statusPill = (conn) => `<span class="pai-pill pai-st-${esc(conn.status)}" role="status"><i></i>${esc(STATUS_TEXT[conn.status] || conn.status)}</span>`;

export function banner(conn, compact = false) {
  if (conn.status === 'connected' || conn.status === 'checking') return '';
  const err = conn.status === 'error';
  const title = err ? 'Can\u2019t reach Private AI' : 'AI is not connected yet';
  const body = err ? esc(conn.message || 'The Private AI service returned an error.')
    : 'The Private AI backend (Cloudflare Workers AI and D1) isn\u2019t deployed yet, so messages can\u2019t be sent and nothing is saved. This page shows real status only.';
  return `<div class="pai-banner${compact ? ' pai-banner-sm' : ''}${err ? ' pai-banner-err' : ''}">${ic(err ? 'alert' : 'plug')}<div><b>${title}</b>${compact ? '' : `<p>${body}</p>`}</div><button type="button" class="pai-btn pai-btn-ghost pai-btn-sm" data-pai="recheck">${ic('refresh')}<span>Check again</span></button></div>`;
}

export const empty = ({ icon = 'chat', title, body = '', action = '' }) => `<div class="pai-empty"><div class="pai-empty-ic">${ic(icon)}</div><h4>${esc(title)}</h4>${body ? `<p>${body}</p>` : ''}${action}</div>`;

export const pageHead = (title, sub, right = '') => `<div class="pai-phead"><div><h2>${esc(title)}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${right ? `<div class="pai-phead-r">${right}</div>` : ''}</div>`;

export const toggle = (key, on, label, desc, disabled = false) => `<div class="pai-row"><div><b>${esc(label)}</b>${desc ? `<p>${esc(desc)}</p>` : ''}</div><button type="button" class="pai-switch${on ? ' on' : ''}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(label)}" data-pai="toggle" data-key="${esc(key)}"${disabled ? ' disabled' : ''}><i></i></button></div>`;

export function ago(t) {
  const n = Number(t); if (!n) return '';
  const s = Math.max(0, Math.round((Date.now() - n) / 1000));
  return s < 60 ? 'just now' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : s < 604800 ? Math.floor(s / 86400) + ' d ago' : new Date(n).toLocaleDateString();
}
export const stamp = (t) => (Number(t) ? new Date(Number(t)).toLocaleString() : '—');
export const num = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString() : '—');
