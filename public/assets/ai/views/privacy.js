import { esc, ic, banner, pageHead, toggle, stamp, ago } from './ui.js';

export function privacyView(s) {
  const p = s.settings.privacy, conn = s.conn.status === 'connected';
  const cur = Array.isArray(s.sessions) ? s.sessions.find((x) => x.cur) : null;
  const sessionBody = s.sessions === null ? '<div class="pai-skel"></div>'
    : !Array.isArray(s.sessions) ? '<p class="pai-muted">Session details are unavailable right now.</p>'
    : `<div class="pai-kvs">${cur ? `<div class="pai-kv"><span>This device</span><b>${esc([cur.city, cur.country].filter(Boolean).join(', ') || 'Unknown location')}</b></div><div class="pai-kv"><span>Signed in</span><b>${esc(stamp(cur.created_at))}</b></div><div class="pai-kv"><span>Last active</span><b>${esc(ago(cur.last_seen))}</b></div>` : ''}<div class="pai-kv"><span>Active sessions</span><b>${s.sessions.length}</b></div></div><a class="pai-link" href="#sessions">Manage sessions</a>`;
  const sec = (ok, label, value) => `<div class="pai-secrow">${ic(ok ? 'check' : 'alert', 'pai-i ' + (ok ? 'pai-ok' : 'pai-warn'))}<span>${label}</span><b>${value}</b></div>`;
  return `${pageHead('Privacy & Security', 'How Private AI protects your conversations.', `<button type="button" class="pai-btn pai-btn-primary" data-pai="save" data-section="privacy"${s.dirty.privacy ? '' : ' disabled'}>Save preferences</button>`)}
  ${banner(s.conn, true)}
  <div class="pai-grid2">
    <div class="pai-card"><div class="pai-card-h"><h3>Access</h3></div><div class="pai-enabled">${ic('lock')}<div><b>Protected by your Vault sign-in</b><p>Private AI uses your existing authenticated Vault session. There is no separate login.</p></div></div></div>
    <div class="pai-card"><div class="pai-card-h"><h3>Session</h3></div>${sessionBody}</div>
    <div class="pai-card"><div class="pai-card-h"><h3>Preferences</h3></div>
      ${toggle('privacy.historyEnabled', p.historyEnabled, 'Save chat history', 'Keep conversations so you can return to them.')}
      ${toggle('privacy.encryptedStorage', p.encryptedStorage, 'Encrypted storage', 'Ask the backend to store conversations encrypted.')}
    </div>
    <div class="pai-card"><div class="pai-card-h"><h3>Your data</h3></div>
      <div class="pai-row"><div><b>Delete a conversation</b><p>Open Conversations and delete any single chat.</p></div><a class="pai-btn pai-btn-ghost pai-btn-sm" href="#ai/conversations">Open</a></div>
      <div class="pai-row"><div><b>Clear all conversations</b><p>Permanently deletes every saved conversation.</p></div><button type="button" class="pai-btn pai-btn-danger pai-btn-sm" data-pai="clear-history"${conn && s.chats.length ? '' : ' disabled'}>Clear all</button></div>
    </div>
    <div class="pai-card"><div class="pai-card-h"><h3>API security</h3></div>
      ${sec(true, 'API keys in this browser', 'None')}
      ${sec(true, 'Requests', 'Vault session + CSRF token')}
      ${sec(true, 'Model access', 'Server-side binding only')}
      ${sec(conn, 'Private AI backend', conn ? 'Connected' : 'Not connected')}
    </div>
    <div class="pai-card pai-explain"><h3>What happens to your data</h3><p>Messages go only to your own Vault Worker, which will run the model on Cloudflare Workers AI. No API key or secret is ever sent to or stored in the browser.</p><p>When chat history is on, conversations will be stored in your Vault's database. When it is off, nothing should be kept after the reply.</p><p>Until the backend is connected, nothing you type here is saved anywhere.</p></div>
  </div>`;
}
