// Small view helpers for the Router Monitor. Everything that comes from logs or people goes through esc(); the site CSP forbids inline styles and handlers.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Asia/Dhaka', T = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' }), D = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });
export const day = (ms) => D.format(ms);
export const clock = (ms) => T.format(ms);
export const when = (ms) => (day(ms) === day(Date.now()) ? clock(ms) : `${day(ms)}, ${clock(ms).slice(0, 5)}`);
export const ago = (ms) => { if (!ms) return 'never'; const s = Math.round((Date.now() - ms) / 1000); return s < 90 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };
export const bytes = (n) => { let v = Number(n) || 0, i = 0; while (v >= 1000 && i < 4) { v /= 1000; i++; } return `${i && v < 10 ? v.toFixed(1) : Math.round(v)} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`; };
export const num = (n) => (Number(n) || 0).toLocaleString('en-US');

export const loading = (what) => `<div class="nc-card nc-empty" role="status">Loading ${esc(what)}…</div>`;
export const failed = (what) => `<div class="nc-card nc-empty" role="alert"><p>Could not load ${esc(what)}.</p><button class="nc-btn" data-a="retry">Try again</button></div>`;
export const empty = (msg) => `<div class="nc-empty">${esc(msg)}</div>`;
/** Switch. `id` ends up in data-id. */
export const sw = (a, id, on, label) => `<button type="button" class="pv-sw" role="switch" aria-checked="${on}" data-a="${a}" data-id="${esc(id)}" aria-label="${esc(label)}"></button>`;

const MSG = { rate_limited: 'Too many requests. Wait a minute and try again.', duplicate: 'This rule already exists.', limit: 'The rule list is full. Delete some rules first.', not_found: 'This item no longer exists. Reload the page.' };
const FIELD = { target: 'Enter a valid domain, for example example.com or *.example.com.', scope: 'Choose who this applies to.', schedule: 'Enter two different times, or leave both empty.', name: 'The name must be 60 characters or fewer.', mac: 'This MAC address is not valid.' };
export const errText = (e) => (e?.error === 'invalid' ? FIELD[e.field] ?? 'This value is not valid.' : MSG[e?.error] ?? 'That did not work. Check your connection and try again.');

let timer = 0;
/** actions: [[label, fn], ...] */
export function toast(msg, { err = false, actions = [] } = {}) {
  document.getElementById('rm-toast')?.remove();
  const t = document.createElement('div'); t.id = 'rm-toast'; t.className = 'nc-toast' + (err ? ' err' : ''); t.setAttribute('role', err ? 'alert' : 'status');
  const s = document.createElement('span'); s.textContent = msg; t.append(s);
  for (const [label, run] of actions) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => { t.remove(); run(); }); t.append(b); }
  document.body.append(t); clearTimeout(timer); timer = setTimeout(() => t.remove(), actions.length ? 9000 : 3500);
}

/** Modal form on the native <dialog> (focus trap and Esc come with it). onOk may throw: the message is shown inside the dialog. */
export function dialog({ title, body, ok = 'Save', danger = false, onOk }) {
  const d = document.createElement('dialog'); d.id = 'rm-dialog'; d.className = 'nc-sheet rm-dlg'; d.setAttribute('aria-labelledby', 'rm-dlg-t');
  d.innerHTML = `<form class="nc-list" novalidate><h3 class="nc-name" id="rm-dlg-t">${esc(title)}</h3>${body}<p class="rm-err" role="alert" hidden></p>
    <div class="nc-row"><button type="submit" class="nc-btn nc-grow ${danger ? 'rm-danger' : 'rm-pri'}">${esc(ok)}</button><button type="button" class="nc-btn" data-close>Cancel</button></div></form>`;
  const f = d.querySelector('form'), er = d.querySelector('.rm-err'), go = d.querySelector('[type=submit]');
  f.addEventListener('submit', async (e) => { e.preventDefault(); go.disabled = true; er.hidden = true; try { await onOk(f); d.close(); } catch (x) { er.textContent = errText(x); er.hidden = false; go.disabled = false; } });
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal(); return d;
}
