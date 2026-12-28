// Online view: who is online, and download / upload per day and for the current month. Every dynamic value is HTML-escaped.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const size = (n) => { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${n.toFixed(i ? 2 : 0)} ${u[i]}`; };
const zero = { down: 0, up: 0 };
const sum = (days) => Object.values(days).reduce((a, d) => ({ down: a.down + d.down, up: a.up + d.up }), zero);
const line = (label, t) => `<div class="nc-row"><span class="nc-grow">${esc(label)}</span><span class="nc-sub">⬇ ${size(t.down)} · ⬆ ${size(t.up)}</span></div>`;

function card(key, title, days, today, pill) {
  const month = sum(days);
  return `<div class="nc-card nc-item"><div class="nc-row"><span class="nc-name nc-grow">${esc(title)}</span>${pill}</div>
    ${line('আজ', days[today] || zero)}${line('এই মাস', month)}<div class="nc-sub">মাসের মোট (ডাউনলোড + আপলোড): <b>${size(month.down + month.up)}</b></div>
    <details data-key="${esc(key)}"><summary class="nc-sub">প্রতিদিনের হিসাব</summary>${Object.keys(days).sort().reverse().map((d) => line(d, days[d])).join('') || '<div class="nc-sub">এখনো কোনো হিসাব নেই</div>'}</details></div>`;
}

async function load(host, back) {
  const r = await fetch('/api/net/usage', { credentials: 'same-origin' });
  if (r.status === 401 || r.status === 423) { location.href = '/'; return; }
  if (!r.ok) throw new Error('load');
  const d = await r.json();
  const open = new Set([...host.querySelectorAll('details[open]')].map((e) => e.dataset.key));
  const month = new Date(`${d.month}-01T00:00:00Z`).toLocaleDateString('bn-BD', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const used = (u) => { const s = sum(u.days); return s.down + s.up; };
  const users = d.users.sort((a, b) => b.online - a.online || used(b) - used(a));
  const count = users.filter((u) => u.online).length;
  host.innerHTML = `<div class="nc-card nc-head"><div><h2 class="nc-title">Online</h2><div class="nc-sub">${esc(month)} · এখন ${count} জন Online · প্রতি মাসের ১ তারিখে নতুন করে শুরু হয়</div></div>${back ? '<a class="nc-btn" href="/app.html">Back</a>' : ''}</div>
    <div class="nc-list">${card('total', 'সবার মোট', d.total, d.today, '')}
    ${users.map((u, i) => card(`u:${u.name}:${i}`, u.name, u.days, d.today, `<span class="nc-pill ${u.online ? 'active' : 'disabled'}">${u.online ? 'Online' : 'Offline'}</span>`)).join('')}</div>`;
  for (const e of host.querySelectorAll('details')) e.open = open.has(e.dataset.key);
}

// Draws into `host` and refreshes every minute until `host` leaves the page.
export function mountOnline(host, back = false) {
  const refresh = () => load(host, back).catch(() => { if (!host.querySelector('.nc-list')) host.innerHTML = '<div class="nc-card nc-empty">লোড করা যায়নি। আবার চেষ্টা করুন।</div>'; });
  host.innerHTML = '<div class="nc-card nc-empty">লোড হচ্ছে…</div>';
  refresh();
  const timer = setInterval(() => (host.isConnected ? refresh() : clearInterval(timer)), 60e3);
}
