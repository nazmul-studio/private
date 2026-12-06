import { MODEL_INFO } from '../contracts.js';
import { esc, ic, banner, pageHead, num, empty } from './ui.js';

export function usageView(s) {
  const conn = s.conn.status === 'connected', u = conn && s.usageState === 'ready' ? s.usage : null;
  const t = u && u.today, q = u && u.quota;
  const val = (v) => (u && v != null && Number.isFinite(Number(v)) ? num(v) : 'Unavailable');
  const pct = t && q && Number(q.requests) > 0 ? Math.min(100, (Number(t.requests) / Number(q.requests)) * 100) : null;
  const card = (icon, label, v, sub = '', extra = '') => `<div class="pai-stat">${`<div class="pai-stat-l">${ic(icon)}<span>${label}</span></div>`}<div class="pai-stat-v${v === 'Unavailable' ? ' pai-na' : ''}">${v}</div>${sub ? `<div class="pai-stat-s">${sub}</div>` : ''}${extra}</div>`;
  const hist = u && Array.isArray(u.history) && u.history.length ? u.history.slice(-30) : null;
  const max = hist ? Math.max(1, ...hist.map((h) => Number(h.requests) || 0)) : 1;
  const reqStatus = !conn ? 'Not connected' : s.usageState === 'error' ? 'Error' : s.usageState === 'ready' ? (u && u.status ? esc(u.status) : 'OK') : 'Loading…';
  return `${pageHead('Usage', 'Daily requests and quota.', `<button type="button" class="pai-btn pai-btn-ghost" data-pai="reload-usage"${conn ? '' : ' disabled'}>${ic('refresh')}<span>Refresh</span></button>`)}
  ${banner(s.conn, true)}
  <section class="pai-stats">
    ${card('usage', 'Requests today', val(t && t.requests), q && q.requests ? 'of ' + num(q.requests) : '', pct === null ? '' : `<div class="pai-meter"><i data-w="${pct.toFixed(1)}"></i></div>`)}
    ${card('spark', 'Tokens today', val(t && t.tokens), q && q.tokens ? 'of ' + num(q.tokens) : '')}
    ${card('clock', 'Daily quota', val(q && q.requests), u ? 'requests' : '')}
    ${card('model', 'Model', esc(MODEL_INFO.name), esc(MODEL_INFO.provider))}
  </section>
  <div class="pai-card"><div class="pai-card-h"><h3>Request status</h3><span class="pai-tag">${reqStatus}</span></div>${s.usageState === 'error' ? `<p class="pai-muted">${esc(s.usageError || '')}</p>` : ''}</div>
  <div class="pai-card"><div class="pai-card-h"><h3>History</h3></div>${hist ? `<div class="pai-bars" role="img" aria-label="Requests per day">${hist.map((h) => `<i data-h="${((Number(h.requests) || 0) / max * 100).toFixed(1)}" title="${esc(h.day)}: ${num(h.requests)} requests"></i>`).join('')}</div>` : empty({ icon: 'usage', title: 'No usage history', body: conn ? 'History appears here once the server reports it.' : 'Usage is shown only from real data. It will appear once Private AI is connected.' })}</div>`;
}
