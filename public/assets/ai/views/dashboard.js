import { MODEL_INFO, PERSONALITIES } from '../contracts.js';
import { esc, ic, mark, statusPill, banner, empty, ago, num, STATUS_TEXT } from './ui.js';

export const personaName = (s) => { const p = PERSONALITIES.find((x) => x.id === s.settings.personalityId); return p ? (p.id === 'custom' && s.settings.customPersonality.name ? s.settings.customPersonality.name : p.name) : '—'; };

export function usageSummary(s) {
  if (s.conn.status !== 'connected') return { text: 'Unavailable', sub: 'Shown once usage data is connected', pct: null };
  if (s.usageState === 'loading' || s.usageState === 'idle') return { text: 'Loading…', sub: '', pct: null };
  const u = s.usage, t = u && u.today, q = u && u.quota;
  if (!t || !Number.isFinite(Number(t.requests))) return { text: 'Unavailable', sub: 'The server returned no usage data', pct: null };
  const pct = q && Number(q.requests) > 0 ? Math.min(100, (Number(t.requests) / Number(q.requests)) * 100) : null;
  return { text: `${num(t.requests)}${q && q.requests ? ' / ' + num(q.requests) : ''}`, sub: 'requests today', pct };
}

export function dashboardView(s) {
  const u = usageSummary(s);
  const stat = (icon, label, value, sub, extra = '') => `<div class="pai-stat"><div class="pai-stat-l">${ic(icon)}<span>${label}</span></div><div class="pai-stat-v">${value}</div>${sub ? `<div class="pai-stat-s">${sub}</div>` : ''}${extra}</div>`;
  const bar = u.pct === null ? '' : `<div class="pai-meter"><i data-w="${u.pct.toFixed(1)}"></i></div>`;
  let recent;
  if (s.conn.status !== 'connected') recent = empty({ icon: 'chat', title: 'No conversations yet', body: 'Conversations appear here once Private AI is connected and you start chatting.' });
  else if (s.chatsState === 'loading' || s.chatsState === 'idle') recent = `<div class="pai-skel"></div><div class="pai-skel"></div>`;
  else if (s.chatsState === 'error') recent = empty({ icon: 'alert', title: 'Couldn\u2019t load conversations', body: esc(s.chatsError || '') });
  else if (!s.chats.length) recent = empty({ icon: 'chat', title: 'No conversations yet', body: 'Start your first private conversation.', action: '<a class="pai-btn pai-btn-primary" href="#ai/chat">Start a conversation</a>' });
  else recent = `<ul class="pai-list">${s.chats.slice(0, 5).map((c) => `<li><a href="#ai/chat/${encodeURIComponent(c.id)}" class="pai-li">${ic('chat')}<span class="pai-li-t">${esc(c.title || 'Untitled conversation')}</span><span class="pai-li-m">${esc(ago(c.updatedAt))}</span></a></li>`).join('')}</ul>`;

  return `
  ${banner(s.conn)}
  <section class="pai-hero">
    <div class="pai-hero-id">${mark('pai-mark-lg')}<div><h2>Private AI</h2><p>Your personal assistant inside the Vault. Your global and religious rules apply to every conversation.</p></div></div>
    <div class="pai-hero-r">${statusPill(s.conn)}<a class="pai-btn pai-btn-primary" href="#ai/chat/new">${ic('plus')}<span>New conversation</span></a></div>
  </section>
  <section class="pai-stats">
    ${stat('model', 'Model', esc(MODEL_INFO.name), esc(MODEL_INFO.provider))}
    ${stat('persona', 'Personality', esc(personaName(s)), '<a href="#ai/personalities">Change</a>')}
    ${stat('plug', 'Connection', esc(STATUS_TEXT[s.conn.status]), s.conn.status === 'connected' ? 'Backend responding' : s.conn.status === 'checking' ? '' : 'Backend not deployed yet')}
    ${stat('usage', 'Daily usage', esc(u.text), esc(u.sub), bar)}
  </section>
  <section class="pai-grid2">
    <div class="pai-card"><div class="pai-card-h"><h3>Recent conversations</h3><a href="#ai/conversations" class="pai-link">View all</a></div>${recent}</div>
    <div class="pai-card"><div class="pai-card-h"><h3>Active rules</h3><a href="#ai/rules" class="pai-link">Edit</a></div>
      <div class="pai-rulecheck">${ic('rules')}<div><b>Global rules are always on</b><p>${s.settings.globalRules.instructions.trim() ? 'Global instructions set.' : 'No global instructions written yet.'} ${s.settings.globalRules.religiousRules.trim() ? 'Religious rules set.' : 'No religious rules written yet.'}</p></div></div>
      <p class="pai-muted">Switching personality never turns these off.</p>
    </div>
  </section>`;
}
