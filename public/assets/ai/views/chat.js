import { PERSONALITIES, LIMITS } from '../contracts.js';
import { renderMarkdown } from '../markdown.js';
import { esc, ic, mark, ago, statusPill } from './ui.js';
import { personaName } from './dashboard.js';

export function chatSide(s) {
  const q = s.sideQuery.trim().toLowerCase();
  let body;
  if (s.conn.status === 'checking') body = '<div class="pai-skel pai-skel-sm"></div><div class="pai-skel pai-skel-sm"></div>';
  else if (s.conn.status !== 'connected') body = '<p class="pai-side-empty">No saved conversations. History appears once Private AI is connected.</p>';
  else if (s.chatsState === 'loading' || s.chatsState === 'idle') body = '<div class="pai-skel pai-skel-sm"></div><div class="pai-skel pai-skel-sm"></div>';
  else if (s.chatsState === 'error') body = `<p class="pai-side-empty">Couldn\u2019t load conversations.</p>`;
  else {
    const list = q ? s.chats.filter((c) => String(c.title || '').toLowerCase().includes(q)) : s.chats;
    body = !s.chats.length ? '<p class="pai-side-empty">No conversations yet.</p>' : !list.length ? '<p class="pai-side-empty">No matches.</p>'
      : `<ul>${list.map((c) => `<li><a href="#ai/chat/${encodeURIComponent(c.id)}" class="pai-side-li${s.chat.id === c.id ? ' on' : ''}"><span>${esc(c.title || 'Untitled conversation')}</span><small>${esc(ago(c.updatedAt))}</small></a></li>`).join('')}</ul>`;
  }
  return body;
}

export function messageHTML(m, s, flags) {
  const isUser = m.role === 'user';
  if (isUser && s.editingId === m.id) {
    return `<div class="pai-msg pai-msg-user pai-editing" data-mid="${esc(m.id)}"><div class="pai-edit"><textarea data-pai-input="edit" rows="3" maxlength="${LIMITS.message}" aria-label="Edit message">${esc(s.editDraft)}</textarea><div class="pai-edit-a"><button type="button" class="pai-btn pai-btn-ghost pai-btn-sm" data-pai="edit-cancel">Keep original</button><button type="button" class="pai-btn pai-btn-primary pai-btn-sm" data-pai="edit-save">Save and resend</button></div></div></div>`;
  }
  const body = isUser ? `<div class="pai-bubble">${esc(m.content).replace(/\n/g, '<br>')}</div>`
    : `<div class="pai-md">${m.content ? renderMarkdown(m.content) : ''}${m.status === 'streaming' ? (m.content ? '<span class="pai-caret"></span>' : '<span class="pai-typing" aria-label="Waiting for response"><i></i><i></i><i></i></span>') : ''}</div>`;
  const busy = s.sending;
  const acts = [];
  if (m.content && m.status !== 'streaming') acts.push(`<button type="button" class="pai-ib" data-pai="copy-msg" data-id="${esc(m.id)}" aria-label="Copy message" title="Copy">${ic('copy')}</button>`);
  if (isUser && !busy && m.status !== 'sending') acts.push(`<button type="button" class="pai-ib" data-pai="edit-msg" data-id="${esc(m.id)}" aria-label="Edit message" title="Edit message">${ic('pen')}</button>`);
  if (!isUser && flags.lastAssistant && !busy && m.status !== 'streaming') acts.push(`<button type="button" class="pai-ib" data-pai="regenerate" aria-label="Regenerate response" title="Regenerate response">${ic('regen')}</button>`);
  const fail = isUser && m.status === 'failed' ? `<div class="pai-msg-fail">${ic('alert')}<span>${esc(m.error || 'Not sent.')}</span>${!busy ? `<button type="button" class="pai-linkbtn" data-pai="retry" data-id="${esc(m.id)}">Retry</button>` : ''}</div>` : '';
  const stopped = !isUser && m.status === 'stopped' ? '<div class="pai-msg-note">Response stopped.</div>' : '';
  return `<div class="pai-msg ${isUser ? 'pai-msg-user' : 'pai-msg-ai'}" data-mid="${esc(m.id)}">${isUser ? '' : `<div class="pai-av">${mark('pai-mark-sm')}</div>`}<div class="pai-msg-c">${body}${fail}${stopped}${acts.length ? `<div class="pai-acts">${acts.join('')}</div>` : ''}</div></div>`;
}

export function threadHTML(s) {
  const msgs = s.chat.messages;
  if (s.chatLoading) return '<div class="pai-thread-in"><div class="pai-skel"></div><div class="pai-skel"></div></div>';
  if (s.chatError) return `<div class="pai-welcome">${ic('alert', 'pai-i pai-i-lg')}<h3>Couldn\u2019t open this conversation</h3><p>${esc(s.chatError)}</p><a class="pai-btn pai-btn-ghost" href="#ai/chat/new">New conversation</a></div>`;
  if (!msgs.length) {
    const disc = s.conn.status === 'disconnected' || s.conn.status === 'error';
    return `<div class="pai-welcome">${mark('pai-mark-xl')}<h3>Start a private conversation</h3><p>Personality: <b>${esc(personaName(s))}</b>. Your global rules apply.</p>${disc ? '<p class="pai-welcome-warn">AI is not connected yet. You can type, but messages can\u2019t be sent until the backend is deployed.</p>' : ''}</div>`;
  }
  let lastA = -1; msgs.forEach((m, i) => { if (m.role === 'assistant') lastA = i; });
  return `<div class="pai-thread-in">${msgs.map((m, i) => messageHTML(m, s, { lastAssistant: i === lastA && i === msgs.length - 1 })).join('')}</div>`;
}

export function chatView(s) {
  const opts = PERSONALITIES.map((p) => `<option value="${p.id}"${s.settings.personalityId === p.id ? ' selected' : ''}>${esc(p.id === 'custom' && s.settings.customPersonality.name ? s.settings.customPersonality.name : p.name)}</option>`).join('');
  const disc = s.conn.status === 'disconnected' || s.conn.status === 'error';
  return `<div class="pai-chat${s.sideOpen ? ' side-open' : ''}" id="pai-chat">
    <aside class="pai-chat-side" id="pai-side" aria-label="Conversations">
      <div class="pai-side-h"><b>Conversations</b><button type="button" class="pai-ib pai-side-x" data-pai="side-close" aria-label="Hide conversations">${ic('x')}</button></div>
      <a href="#ai/chat/new" class="pai-btn pai-btn-primary pai-btn-block">${ic('plus')}<span>New conversation</span></a>
      <label class="pai-search pai-search-sm">${ic('search')}<input type="search" data-pai-input="side-search" placeholder="Search" value="${esc(s.sideQuery)}" aria-label="Search conversations" autocomplete="off"></label>
      <nav class="pai-side-list" id="pai-side-list">${chatSide(s)}</nav>
    </aside>
    <div class="pai-side-bd" data-pai="side-close"></div>
    <section class="pai-chat-main">
      <header class="pai-chat-top">
        <button type="button" class="pai-ib pai-side-btn" data-pai="side-open" aria-label="Show conversations">${ic('panel')}</button>
        <div class="pai-chat-title"><b id="pai-chat-title">${esc(s.chat.title || (s.chat.messages.length ? 'Unsaved conversation' : 'New conversation'))}</b>${s.chat.id ? '' : (s.chat.messages.length ? '<small>Not saved</small>' : '')}</div>
        <label class="pai-persona-sel" title="Personality">${ic('persona')}<select data-pai-input="persona" aria-label="Personality">${opts}</select></label>
        ${statusPill(s.conn)}
        <button type="button" class="pai-ib pai-ib-danger" data-pai="delete-current" aria-label="Delete conversation" title="Delete conversation"${s.chat.messages.length || s.chat.id ? '' : ' disabled'}>${ic('bin')}</button>
      </header>
      <div class="pai-thread" id="pai-thread" tabindex="-1">${threadHTML(s)}</div>
      <button type="button" class="pai-jump" id="pai-jump" data-pai="jump" aria-label="Scroll to latest" hidden>${ic('down')}</button>
      <form class="pai-composer" id="pai-composer" autocomplete="off">
        ${disc ? `<div class="pai-comp-warn">${ic('plug')}<span>AI is not connected yet. Messages can\u2019t be sent.</span></div>` : ''}
        <div class="pai-comp-box">
          <textarea id="pai-input" data-pai-input="composer" rows="1" maxlength="${LIMITS.message}" placeholder="Message Private AI" aria-label="Message" enterkeyhint="send">${esc(s.draft)}</textarea>
          <button type="submit" class="pai-send${s.sending ? ' is-stop' : ''}" id="pai-send" aria-label="${s.sending ? 'Stop response' : 'Send message'}" title="${s.sending ? 'Stop' : 'Send'}"${!s.sending && !s.draft.trim() ? ' disabled' : ''}>${ic(s.sending ? 'stop' : 'send')}</button>
        </div>
        <div class="pai-comp-hint"><span>Enter to send · Shift + Enter for a new line</span></div>
      </form>
    </section>
  </div>`;
}
