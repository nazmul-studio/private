import { esc, ic, banner, pageHead, stamp, ago } from './ui.js';

export function privacyView(s) {
  const cur = Array.isArray(s.sessions) ? s.sessions.find((x) => x.cur) : null;
  const conn = s.conn.status === 'connected';
  const sessionBody = s.sessions === null ? '<div class="pai-skel"></div>'
    : !Array.isArray(s.sessions) ? '<p class="pai-muted">Session details are unavailable right now.</p>'
    : `<div class="pai-kvs">${cur ? `<div class="pai-kv"><span>This device</span><b>${esc([cur.city, cur.country].filter(Boolean).join(', ') || 'Unknown location')}</b></div><div class="pai-kv"><span>Signed in</span><b>${esc(stamp(cur.created_at))}</b></div><div class="pai-kv"><span>Last active</span><b>${esc(ago(cur.last_seen))}</b></div>` : ''}<div class="pai-kv"><span>Active sessions</span><b>${s.sessions.length}</b></div></div><a class="pai-link" href="#sessions">Manage sessions</a>`;
  const sec = (ok, label, value) => `<div class="pai-secrow">${ic(ok ? 'check' : 'alert', 'pai-i ' + (ok ? 'pai-ok' : 'pai-warn'))}<span>${label}</span><b>${value}</b></div>`;
  return `${pageHead('Privacy & Security', 'How Private AI handles your conversations.')}
  ${banner(s.conn, true)}
  <div class="pai-grid2">
    <div class="pai-card"><div class="pai-card-h"><h3>Access</h3></div><div class="pai-enabled">${ic('lock')}<div><b>Protected by your Vault sign-in</b><p>Private AI uses your existing authenticated Vault session. There is no separate login.</p></div></div></div>
    <div class="pai-card"><div class="pai-card-h"><h3>Session</h3></div>${sessionBody}</div>
    <div class="pai-card"><div class="pai-card-h"><h3>Storage</h3></div><div class="pai-enabled">${ic('lock')}<div><b>Conversations are not saved</b><p>Private AI keeps no chat history and no memory on the server. A conversation exists only in this tab and is gone when you reload or close it.</p></div></div></div>
    <div class="pai-card"><div class="pai-card-h"><h3>Your data</h3></div>
      <div class="pai-row"><div><b>Start over</b><p>Open a new conversation. The current one is discarded.</p></div><a class="pai-btn pai-btn-ghost pai-btn-sm" href="#ai/chat/new">New</a></div>
    </div>
    <div class="pai-card"><div class="pai-card-h"><h3>API security</h3></div>
      ${sec(true, 'API keys in this browser', 'None')}
      ${sec(true, 'Requests', 'Vault session + CSRF token')}
      ${sec(true, 'Model access', 'Server-side binding only')}
      ${sec(conn, 'Private AI backend', conn ? 'Connected' : 'Not connected')}
    </div>
    <div class="pai-card pai-explain"><h3>What happens to your data</h3><p>Your messages go to your own Vault Worker, which sends the recent part of the conversation, together with your rules, to Cloudflare Workers AI so the model can write each reply. The Worker does not store them and does not log message text. No API key or secret is ever sent to or stored in the browser.</p><p>Nothing is end-to-end encrypted yet, and there is no permanent AI memory: the model only sees what is sent with the current request.</p></div>
  </div>`;
}
