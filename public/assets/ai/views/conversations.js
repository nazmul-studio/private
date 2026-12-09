import { esc, ic, banner, empty, pageHead, ago, num } from './ui.js';

export function conversationsView(s) {
  const q = s.convQuery.trim().toLowerCase();
  const disabled = s.conn.status !== 'connected' || !s.chats.length;
  const head = pageHead('Conversations', 'Conversations aren\u2019t stored on the server.', `<button type="button" class="pai-btn pai-btn-danger" data-pai="clear-history"${disabled ? ' disabled' : ''}>${ic('bin')}<span>Clear history</span></button>`);
  const search = `<label class="pai-search">${ic('search')}<input type="search" data-pai-input="conv-search" placeholder="Search conversations" value="${esc(s.convQuery)}" autocomplete="off" aria-label="Search conversations"></label>`;
  let body;
  if (s.conn.status === 'checking') body = '<div class="pai-skel"></div><div class="pai-skel"></div>';
  else if (s.conn.status !== 'connected') body = empty({ icon: 'list', title: 'No conversations yet', body: 'Once Private AI is connected you can chat here. Nothing has been saved so far.' });
  else if (s.chatsState === 'loading' || s.chatsState === 'idle') body = '<div class="pai-skel"></div><div class="pai-skel"></div><div class="pai-skel"></div>';
  else if (s.chatsState === 'error') body = empty({ icon: 'alert', title: 'Couldn\u2019t load conversations', body: esc(s.chatsError || ''), action: '<button type="button" class="pai-btn pai-btn-ghost" data-pai="reload-chats">Try again</button>' });
  else {
    const list = q ? s.chats.filter((c) => String(c.title || '').toLowerCase().includes(q)) : s.chats;
    body = !s.chats.length ? empty({ icon: 'chat', title: 'Conversations aren\u2019t saved', body: 'Private AI keeps no chat history. A conversation exists only in the open tab until you reload or close it.', action: '<a class="pai-btn pai-btn-primary" href="#ai/chat/new">New conversation</a>' })
      : !list.length ? empty({ icon: 'search', title: 'No matches', body: `Nothing matches \u201c${esc(s.convQuery)}\u201d.` })
      : `<ul class="pai-list pai-list-lg">${list.map((c) => `<li class="pai-li-row"><a href="#ai/chat/${encodeURIComponent(c.id)}" class="pai-li">${ic('chat')}<span class="pai-li-t">${esc(c.title || 'Untitled conversation')}</span><span class="pai-li-m">${c.messageCount != null ? num(c.messageCount) + ' messages \u00b7 ' : ''}${esc(ago(c.updatedAt))}</span></a><button type="button" class="pai-ib pai-ib-danger" data-pai="delete-chat" data-id="${esc(c.id)}" aria-label="Delete conversation" title="Delete conversation">${ic('bin')}</button></li>`).join('')}</ul>`;
  }
  return `${head}${banner(s.conn)}<div class="pai-card">${search}${body}</div>`;
}
