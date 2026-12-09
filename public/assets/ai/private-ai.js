/**
 * PRIVATE AI — module controller (frontend only).
 *
 * Mounted by app.js like Card Vault and DNS: initPrivateAI(document.getElementById('view-ai')).
 * Routes live under the existing hash router: #ai, #ai/chat, #ai/chat/<id>, #ai/conversations, #ai/personalities, #ai/rules, #ai/model, #ai/privacy, #ai/usage.
 *
 * Honesty rules built in:
 *  - No sample conversations, messages, replies or usage numbers. Lists stay empty until the real API returns data.
 *  - "Connected" is shown only after the backend actually answered. Otherwise the UI shows a genuine disconnected state.
 *  - Settings start from defaults; Save calls the real API and reports that nothing was saved if the backend is missing.
 *  - All markup is escaped; no inline styles or handlers (the Vault CSP forbids them). Data attributes use the data-pai prefix so
 *    the Vault's own click handler in app.js never reacts to them.
 */
import * as api from './api.js';
import { cloneDefaults, normalizeSettings, PERSONALITIES, CONTEXT } from './contracts.js';
import { esc, ic, mark, statusPill } from './views/ui.js';
import { dashboardView } from './views/dashboard.js';
import { chatView, chatSide, threadHTML, messageHTML } from './views/chat.js';
import { conversationsView } from './views/conversations.js';
import { personalitiesView } from './views/personalities.js';
import { rulesView } from './views/rules.js';
import { modelView } from './views/model.js';
import { privacyView } from './views/privacy.js';
import { usageView } from './views/usage.js';

{ if (!document.querySelector('link[href="/assets/ai.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/ai.css'; document.head.appendChild(l); } }

const NAV = [
  ['', 'Overview', 'home'], ['chat', 'Chat', 'chat'], ['conversations', 'Conversations', 'list'], ['personalities', 'Personalities', 'persona'],
  ['rules', 'Global Rules', 'rules'], ['model', 'Model Settings', 'model'], ['privacy', 'Privacy', 'privacy'], ['usage', 'Usage', 'usage'],
];
const VIEWS = new Set(NAV.map((n) => n[0]));
const SECTIONS = { persona: ['personalityId', 'customPersonality'], rules: ['globalRules'], model: ['model'], privacy: ['privacy'] };
const clone = (o) => JSON.parse(JSON.stringify(o));
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, clone(o[k])]));
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };
const sectionOf = (key) => Object.keys(SECTIONS).find((s) => SECTIONS[s].includes(key.split('.')[0]));
const tmpId = () => 'local-' + Math.random().toString(36).slice(2, 10);
const THEME_KEY = 'pai-theme'; // UI preference only (light/dark); no conversation data is ever kept in the browser

/**
 * The recent turns sent with every request (the server keeps nothing between requests): everything up to and including the message being
 * answered, without failed or still-streaming turns, newest turns first within CONTEXT limits. The server applies its own limits too.
 */
function contextFor(messages, user) {
  const at = messages.indexOf(user), upto = at < 0 ? messages : messages.slice(0, at + 1);
  const keep = upto.filter((m) => m === user || (m.content && m.status !== 'failed' && m.status !== 'streaming'));
  const out = []; let chars = 0;
  for (let i = keep.length - 1; i >= 0 && out.length < CONTEXT.maxMessages; i--) {
    const m = keep[i]; if (out.length && chars + m.content.length > CONTEXT.maxChars) break;
    out.unshift({ role: m.role, content: m.content }); chars += m.content.length;
  }
  return out;
}

class PrivateAI {
  constructor(host) {
    this.host = host; this.mounted = false; this.toastT = 0; this.raf = 0;
    const defaults = cloneDefaults();
    this.s = {
      view: '', id: '', theme: localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark',
      conn: { status: 'checking' }, settings: defaults, saved: clone(defaults), dirty: { persona: false, rules: false, model: false, privacy: false },
      chats: [], chatsState: 'idle', chatsError: '', convQuery: '', sideQuery: '', sideOpen: false,
      usage: null, usageState: 'idle', usageError: '', sessions: null,
      chat: { id: null, title: '', messages: [] }, chatLoading: false, chatError: '', draft: '', sending: false, abort: null,
      editingId: null, editDraft: '', stick: true,
    };
  }

  /* ---------- lifecycle ---------- */
  mount() {
    this.mounted = true;
    this.host.classList.add('pai-root');
    this.host.innerHTML = `<div class="pai">
      <header class="pai-top">
        <div class="pai-brand">${mark()}<div><b>Private AI</b><small>Personal assistant</small></div></div>
        <div class="pai-top-r"><span id="pai-status"></span>
          <button type="button" class="pai-ib" data-pai="theme" id="pai-theme" aria-label="Switch theme" title="Switch theme"></button></div>
      </header>
      <nav class="pai-nav" aria-label="Private AI">${NAV.map(([v, label, icon]) => `<a href="#ai${v ? '/' + v : ''}" data-view="${v}" class="pai-nav-a">${ic(icon)}<span>${label}</span></a>`).join('')}</nav>
      <div class="pai-content" id="pai-content"></div>
    </div><div class="pai-toast" id="pai-toast" role="status" aria-live="polite" hidden></div>`;
    this.applyTheme();
    this.host.addEventListener('click', (e) => this.onClick(e));
    this.host.addEventListener('input', (e) => this.onInput(e));
    this.host.addEventListener('change', (e) => this.onChange(e));
    this.host.addEventListener('keydown', (e) => this.onKey(e));
    this.host.addEventListener('submit', (e) => { if (e.target.id === 'pai-composer') { e.preventDefault(); this.s.sending ? this.stop() : this.send(this.s.draft); } });
    const fit = () => this.fitChat();
    addEventListener('resize', fit);
    if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
    api.loadSession().catch(() => {});
    this.loadSessions();
    this.checkConnection(false);
  }

  enter() {
    if (!this.mounted) this.mount();
    const parts = location.hash.slice(1).split('/'); // ["ai", view, id]
    const view = VIEWS.has(parts[1] || '') ? (parts[1] || '') : '';
    const id = parts[2] ? decodeURIComponent(parts[2]) : '';
    const changed = view !== this.s.view || id !== this.s.id || !this.rendered;
    this.s.view = view; this.s.id = id; this.s.sideOpen = false;
    document.title = 'Private AI | private';
    if (view === 'chat') this.openChat(id); else this.render();
    if (changed) window.scrollTo(0, 0);
  }

  /* ---------- data ---------- */
  async checkConnection(force) {
    this.s.conn = { status: 'checking' }; this.renderStatus(); if (this.rendered) this.render();
    const r = await api.probe(force);
    this.s.conn = r.status === 'error' ? { status: 'error', message: r.message } : { status: r.status };
    if (r.status === 'connected') {
      const fresh = normalizeSettings(r.settings);
      for (const [sec, keys] of Object.entries(SECTIONS)) { for (const k of keys) { this.s.saved[k] = clone(fresh[k]); if (!this.s.dirty[sec]) this.s.settings[k] = clone(fresh[k]); } }
      this.loadChats(); this.loadUsage();
    } else { this.s.chats = []; this.s.chatsState = 'idle'; this.s.usage = null; this.s.usageState = 'idle'; }
    this.render();
  }

  async loadChats() {
    if (this.s.conn.status !== 'connected') return;
    this.s.chatsState = 'loading'; this.renderSideOrView();
    try { this.s.chats = await api.listChats(); this.s.chatsState = 'ready'; }
    catch (e) { if (e instanceof api.NotConnectedError) return this.lostConnection(); this.s.chatsState = 'error'; this.s.chatsError = e.message; }
    this.renderSideOrView();
  }

  async loadUsage() {
    if (this.s.conn.status !== 'connected') return;
    this.s.usageState = 'loading'; if (this.s.view === 'usage' || this.s.view === '') this.render();
    try { this.s.usage = await api.getUsage(); this.s.usageState = 'ready'; }
    catch (e) { if (e instanceof api.NotConnectedError) { this.s.usageState = 'idle'; this.s.usage = null; this.s.usageError = 'The usage endpoint isn\u2019t available yet.'; } else { this.s.usageState = 'error'; this.s.usageError = e.message; } }
    if (this.s.view === 'usage' || this.s.view === '') this.render();
  }

  async loadSessions() {
    try { const r = await fetch('/api/sessions', { credentials: 'same-origin', cache: 'no-store' }); this.s.sessions = r.ok ? await r.json() : false; }
    catch { this.s.sessions = false; }
    if (this.s.view === 'privacy') this.render();
  }

  lostConnection() { api.markDisconnected(); this.s.conn = { status: 'disconnected' }; this.s.chats = []; this.s.chatsState = 'idle'; this.render(); }

  /* ---------- rendering ---------- */
  renderStatus() { const el = this.host.querySelector('#pai-status'); if (el) el.innerHTML = statusPill(this.s.conn); }

  applyTheme() {
    this.host.classList.toggle('pai-light', this.s.theme === 'light');
    const b = this.host.querySelector('#pai-theme'); if (b) b.innerHTML = ic(this.s.theme === 'light' ? 'moon' : 'sun');
  }

  render() {
    if (!this.mounted) return;
    this.rendered = true; this.renderStatus();
    this.host.querySelectorAll('.pai-nav-a').forEach((a) => { const on = a.dataset.view === this.s.view; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const c = this.host.querySelector('#pai-content'), s = this.s;
    const focus = this.captureFocus();
    const html = s.view === 'chat' ? chatView(s) : s.view === 'conversations' ? conversationsView(s) : s.view === 'personalities' ? personalitiesView(s)
      : s.view === 'rules' ? rulesView(s) : s.view === 'model' ? modelView(s) : s.view === 'privacy' ? privacyView(s) : s.view === 'usage' ? usageView(s) : dashboardView(s);
    const oldThread = c.querySelector('#pai-thread'), oldTop = oldThread ? oldThread.scrollTop : 0;
    c.innerHTML = html;
    c.classList.toggle('pai-content-chat', s.view === 'chat');
    this.paintMeters(c);
    if (s.view === 'chat') {
      const th = c.querySelector('#pai-thread');
      th.addEventListener('scroll', () => this.onThreadScroll(), { passive: true });
      this.autosize(); this.fitChat();
      if (s.stick) this.toBottom(); else th.scrollTop = oldTop;
      this.onThreadScroll();
    }
    this.restoreFocus(focus);
  }

  renderSideOrView() {
    if (this.s.view === 'chat') { const el = this.host.querySelector('#pai-side-list'); if (el) el.innerHTML = chatSide(this.s); }
    else if (this.s.view === '' || this.s.view === 'conversations' || this.s.view === 'privacy') this.render();
  }

  renderThread() {
    const th = this.host.querySelector('#pai-thread'); if (!th) return;
    th.innerHTML = threadHTML(this.s); if (this.s.stick) this.toBottom(); this.onThreadScroll();
    this.updateComposer();
    const t = this.host.querySelector('#pai-chat-title'); if (t) t.textContent = this.s.chat.title || (this.s.chat.messages.length ? 'Unsaved conversation' : 'New conversation');
  }

  /** Streaming: re-render only the last message, at most once per frame. */
  renderLast() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      const th = this.host.querySelector('#pai-thread'), msgs = this.s.chat.messages, m = msgs[msgs.length - 1]; if (!th || !m) return;
      const el = th.querySelector(`[data-mid="${CSS.escape(m.id)}"]`);
      if (!el) return this.renderThread();
      el.outerHTML = messageHTML(m, this.s, { lastAssistant: m.role === 'assistant' });
      if (this.s.stick) this.toBottom();
    });
  }

  updateComposer() {
    const b = this.host.querySelector('#pai-send'); if (!b) return;
    b.classList.toggle('is-stop', this.s.sending); b.innerHTML = ic(this.s.sending ? 'stop' : 'send');
    b.setAttribute('aria-label', this.s.sending ? 'Stop response' : 'Send message'); b.title = this.s.sending ? 'Stop' : 'Send';
    b.disabled = !this.s.sending && !this.s.draft.trim();
  }

  paintMeters(root) {
    root.querySelectorAll('[data-w]').forEach((e) => { e.style.width = Math.max(0, Math.min(100, Number(e.dataset.w))) + '%'; });
    root.querySelectorAll('[data-h]').forEach((e) => { e.style.height = Math.max(2, Math.min(100, Number(e.dataset.h))) + '%'; });
  }

  captureFocus() {
    const a = document.activeElement; if (!a || !this.host.contains(a) || !a.dataset || !a.dataset.paiInput) return null;
    return { sel: `[data-pai-input="${a.dataset.paiInput}"]${a.dataset.key ? `[data-key="${a.dataset.key}"]` : ''}`, start: a.selectionStart, end: a.selectionEnd };
  }
  restoreFocus(f) {
    if (!f) return; const el = this.host.querySelector(f.sel); if (!el) return;
    el.focus({ preventScroll: true }); try { if (f.start != null) el.setSelectionRange(f.start, f.end); } catch { /* range inputs */ }
  }

  /* ---------- chat layout (iPhone keyboard, auto-scroll) ---------- */
  fitChat() {
    const el = this.host.querySelector('#pai-chat'); if (!el || this.host.classList.contains('hidden')) return;
    const vv = window.visualViewport, vh = vv ? vv.height : innerHeight, top = el.getBoundingClientRect().top - (vv ? vv.offsetTop : 0);
    el.style.height = Math.max(340, Math.round(vh - Math.max(0, top) - 12)) + 'px';
    if (this.s.stick) this.toBottom();
  }
  toBottom() { const th = this.host.querySelector('#pai-thread'); if (th) th.scrollTop = th.scrollHeight; }
  onThreadScroll() {
    const th = this.host.querySelector('#pai-thread'), j = this.host.querySelector('#pai-jump'); if (!th) return;
    this.s.stick = th.scrollHeight - th.scrollTop - th.clientHeight < 80;
    if (j) j.hidden = this.s.stick || !this.s.chat.messages.length;
  }
  autosize() { const t = this.host.querySelector('#pai-input'); if (!t) return; t.style.height = 'auto'; t.style.height = Math.min(220, t.scrollHeight) + 'px'; }

  /* ---------- chat actions ---------- */
  async openChat(id) {
    const s = this.s;
    if (id === 'new') {
      if (s.sending) this.stop();
      s.chat = { id: null, title: '', messages: [] }; s.chatError = ''; s.editingId = null; s.stick = true;
      history.replaceState(null, '', '#ai/chat'); s.id = '';
      this.render(); this.host.querySelector('#pai-input')?.focus({ preventScroll: true }); return;
    }
    if (!id || id === s.chat.id) { s.chatError = s.chatError && !id ? '' : s.chatError; this.render(); return; }
    if (s.sending) this.stop();
    s.chat = { id, title: '', messages: [] }; s.chatLoading = true; s.chatError = ''; s.editingId = null; s.stick = true; this.render();
    try {
      const d = await api.getChat(id);
      if (this.s.chat.id !== id) return;
      s.chat = { id: d.id || id, title: d.title || '', messages: (Array.isArray(d.messages) ? d.messages : []).filter((m) => m && (m.role === 'user' || m.role === 'assistant')).map((m) => ({ id: String(m.id ?? tmpId()), role: m.role, content: String(m.content ?? ''), status: 'done', createdAt: m.createdAt })) };
    } catch (e) {
      if (this.s.chat.id !== id) return;
      if (e instanceof api.NotConnectedError) { s.chatError = 'Private AI isn\u2019t connected yet, so this conversation can\u2019t be loaded.'; this.lostConnection(); }
      else s.chatError = e.code === 'chat_not_found' ? 'This conversation no longer exists.' : e.message;
    }
    s.chatLoading = false; this.render();
  }

  async send(text, opts = {}) {
    const s = this.s, content = String(text || '').trim();
    if (!content || s.sending) return;
    let user;
    if (opts.retryId) { user = s.chat.messages.find((m) => m.id === opts.retryId); if (!user) return; user.status = 'sending'; user.error = ''; }
    else if (opts.editId) {
      const i = s.chat.messages.findIndex((m) => m.id === opts.editId); if (i < 0) return;
      user = { ...s.chat.messages[i], content, status: 'sending', error: '' }; s.chat.messages = s.chat.messages.slice(0, i).concat(user);
    } else { user = { id: tmpId(), role: 'user', content, status: 'sending', createdAt: Date.now() }; s.chat.messages.push(user); s.draft = ''; const t = this.host.querySelector('#pai-input'); if (t) { t.value = ''; this.autosize(); } }
    s.editingId = null; s.stick = true;
    await this.runRequest({ message: content, user, editMessageId: opts.editId && !String(opts.editId).startsWith('local-') ? opts.editId : null });
  }

  async regenerate() {
    const s = this.s, msgs = s.chat.messages; if (s.sending || !msgs.length) return;
    const last = msgs[msgs.length - 1]; if (last.role !== 'assistant') return;
    const user = [...msgs].reverse().find((m) => m.role === 'user'); if (!user) return;
    s.chat.messages = msgs.slice(0, -1); s.stick = true;
    await this.runRequest({ message: user.content, user, regenerate: true });
  }

  async runRequest({ message, user, regenerate = false, editMessageId = null }) {
    const s = this.s, chatRef = s.chat;
    const ai = { id: tmpId(), role: 'assistant', content: '', status: 'streaming' };
    chatRef.messages.push(ai); s.sending = true; s.abort = new AbortController(); this.renderThread();
    try {
      const rules = s.settings.globalRules, mdl = s.settings.model;
      const res = await api.sendMessage({
        conversationId: chatRef.id, message, messages: contextFor(chatRef.messages, user), personalityId: s.settings.personalityId, regenerate, editMessageId, signal: s.abort.signal,
        settings: { globalRules: { instructions: rules.instructions, religiousRules: rules.religiousRules }, customPersonality: clone(s.settings.customPersonality), model: { temperature: mdl.temperature, maxTokens: mdl.maxTokens } },
        onEvent: (ev) => {
          if (ev.type === 'meta') {
            if (ev.conversationId) chatRef.id = String(ev.conversationId);
            if (ev.userMessageId) user.id = String(ev.userMessageId);
            if (ev.messageId) ai.id = String(ev.messageId);
            if (ev.title) chatRef.title = String(ev.title);
            user.status = 'sent';
          } else if (ev.type === 'delta') { ai.content += ev.text; if (s.chat === chatRef) this.renderLast(); }
        },
      });
      if (res.messageId) ai.id = String(res.messageId);
      if (res.conversationId) chatRef.id = String(res.conversationId);
      if (res.title) chatRef.title = String(res.title);
      user.status = 'sent'; ai.status = 'done';
      if (s.chat === chatRef && chatRef.id && location.hash !== '#ai/chat/' + encodeURIComponent(chatRef.id)) { history.replaceState(null, '', '#ai/chat/' + encodeURIComponent(chatRef.id)); s.id = chatRef.id; }
      if (s.conn.status !== 'connected') { s.conn = { status: 'connected' }; this.renderStatus(); }
      this.loadChats();
    } catch (e) {
      if (e && e.name === 'AbortError') { if (ai.content) ai.status = 'stopped'; else chatRef.messages = chatRef.messages.filter((m) => m !== ai); if (user.status === 'sending') user.status = 'sent'; }
      else {
        chatRef.messages = chatRef.messages.filter((m) => m !== ai || m.content);
        if (ai.content) ai.status = 'stopped';
        user.status = 'failed';
        if (e instanceof api.NotConnectedError) { user.error = 'Not sent. AI isn\u2019t connected yet.'; api.markDisconnected(); s.conn = { status: 'disconnected' }; }
        else user.error = 'Not sent. ' + (e && e.message ? e.message : 'Something went wrong.');
      }
    } finally {
      s.sending = false; s.abort = null;
      if (s.chat === chatRef) this.render();
    }
  }

  stop() { if (this.s.abort) this.s.abort.abort(); }

  async deleteConversation(id, { current = false } = {}) {
    const s = this.s;
    if (!confirm('Delete this conversation? This cannot be undone.')) return;
    if (current && !s.chat.id) { if (s.sending) this.stop(); s.chat = { id: null, title: '', messages: [] }; this.render(); return; }
    try {
      await api.deleteChat(id);
      s.chats = s.chats.filter((c) => c.id !== id);
      if (s.chat.id === id) { if (s.sending) this.stop(); s.chat = { id: null, title: '', messages: [] }; if (s.view === 'chat') { history.replaceState(null, '', '#ai/chat'); s.id = ''; } }
      this.toast('Conversation deleted.'); this.render();
    } catch (e) { if (e instanceof api.NotConnectedError) { this.lostConnection(); this.toast('Nothing deleted. Private AI isn\u2019t connected yet.'); } else this.toast(e.message); }
  }

  async clearHistory() {
    const s = this.s; if (!s.chats.length) return;
    if (!confirm(`Delete all ${s.chats.length} conversations? This cannot be undone.`)) return;
    let n = 0;
    for (const c of [...s.chats]) {
      try { await api.deleteChat(c.id); n++; s.chats = s.chats.filter((x) => x.id !== c.id); }
      catch (e) { if (e instanceof api.NotConnectedError) { this.lostConnection(); this.toast('Private AI isn\u2019t connected.'); return; } this.toast(`Stopped after ${n}: ${e.message}`); break; }
    }
    if (s.chat.id && !s.chats.some((c) => c.id === s.chat.id)) s.chat = { id: null, title: '', messages: [] };
    if (n) this.toast(`${n} conversation${n === 1 ? '' : 's'} deleted.`);
    this.loadChats(); this.render();
  }

  /* ---------- settings ---------- */
  markDirty(section) {
    this.s.dirty[section] = JSON.stringify(pick(this.s.settings, SECTIONS[section])) !== JSON.stringify(pick(this.s.saved, SECTIONS[section]));
    this.host.querySelectorAll(`[data-pai="save"][data-section="${section}"],[data-pai="reset"][data-section="${section}"]`).forEach((b) => { b.disabled = !this.s.dirty[section]; });
  }

  async save(section) {
    const payload = pick(this.s.settings, SECTIONS[section]);
    const btn = this.host.querySelector(`[data-pai="save"][data-section="${section}"]`); if (btn) btn.disabled = true;
    try {
      const fresh = await api.updateSettings(payload);
      for (const k of SECTIONS[section]) { this.s.saved[k] = clone(fresh[k]); this.s.settings[k] = clone(fresh[k]); }
      this.s.dirty[section] = false; this.toast('Saved.');
    } catch (e) {
      if (e instanceof api.ApiError && e.code === 'settings_not_persisted') { // the server keeps no settings: they stay in this tab and are sent with each message
        for (const k of SECTIONS[section]) this.s.saved[k] = clone(this.s.settings[k]);
        this.s.dirty[section] = false; this.toast('Applied to this tab only. Settings aren\u2019t stored on the server.');
      }
      else if (e instanceof api.NotConnectedError) { this.lostConnection(); this.toast('Not saved. The Private AI backend isn\u2019t connected yet.'); }
      else this.toast('Not saved. ' + e.message);
    }
    this.render();
  }

  reset(section) { for (const k of SECTIONS[section]) this.s.settings[k] = clone(this.s.saved[k]); this.s.dirty[section] = false; this.render(); }

  /* ---------- events ---------- */
  onClick(e) {
    const t = e.target.closest('[data-pai]'); if (!t || !this.host.contains(t)) return;
    const a = t.dataset.pai, id = t.dataset.id, s = this.s;
    switch (a) {
      case 'theme': s.theme = s.theme === 'light' ? 'dark' : 'light'; try { localStorage.setItem(THEME_KEY, s.theme); } catch {} this.applyTheme(); break;
      case 'recheck': this.checkConnection(true); break;
      case 'side-open': s.sideOpen = true; this.host.querySelector('#pai-chat')?.classList.add('side-open'); break;
      case 'side-close': s.sideOpen = false; this.host.querySelector('#pai-chat')?.classList.remove('side-open'); break;
      case 'jump': s.stick = true; this.toBottom(); this.onThreadScroll(); break;
      case 'copy-msg': { const m = s.chat.messages.find((x) => x.id === id); if (m) this.copy(m.content); break; }
      case 'copy-code': { const code = t.closest('.pai-code')?.querySelector('code'); if (code) this.copy(code.textContent); break; }
      case 'edit-msg': { const m = s.chat.messages.find((x) => x.id === id); if (!m || s.sending) break; s.editingId = id; s.editDraft = m.content; this.renderThread(); const ta = this.host.querySelector('[data-pai-input="edit"]'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } break; }
      case 'edit-cancel': s.editingId = null; this.renderThread(); break;
      case 'edit-save': { const v = s.editDraft.trim(); if (v) this.send(v, { editId: s.editingId }); break; }
      case 'retry': { const m = s.chat.messages.find((x) => x.id === id); if (m) this.send(m.content, { retryId: id }); break; }
      case 'regenerate': this.regenerate(); break;
      case 'delete-current': this.deleteConversation(s.chat.id, { current: true }); break;
      case 'delete-chat': this.deleteConversation(id); break;
      case 'clear-history': this.clearHistory(); break;
      case 'reload-chats': this.loadChats(); break;
      case 'reload-usage': this.loadUsage(); break;
      case 'pick-persona': if (PERSONALITIES.some((p) => p.id === id)) { s.settings.personalityId = id; this.markDirty('persona'); this.render(); } break;
      case 'toggle': { const k = t.dataset.key; setPath(s.settings, k, !getPath(s.settings, k)); this.markDirty(sectionOf(k)); this.render(); break; }
      case 'save': this.save(t.dataset.section); break;
      case 'reset': this.reset(t.dataset.section); break;
    }
  }

  onInput(e) {
    const t = e.target, k = t.dataset && t.dataset.paiInput; if (!k) return;
    const s = this.s;
    if (k === 'composer') { s.draft = t.value; this.autosize(); this.updateComposer(); }
    else if (k === 'edit') s.editDraft = t.value;
    else if (k === 'conv-search') { s.convQuery = t.value; this.render(); }
    else if (k === 'side-search') { s.sideQuery = t.value; const el = this.host.querySelector('#pai-side-list'); if (el) el.innerHTML = chatSide(s); }
    else if (k === 'field') {
      const key = t.dataset.key, type = t.dataset.type;
      let v = t.value; if (type === 'number') v = Number(v); if (type === 'int') { v = parseInt(v, 10); if (!Number.isFinite(v)) return; }
      setPath(s.settings, key, v);
      if (type === 'int') s.settings.model = normalizeSettings({ ...s.settings }).model; // keep within limits
      const out = this.host.querySelector(`[data-out="${key}"]`); if (out) out.textContent = Number(v).toFixed(2);
      const cnt = this.host.querySelector(`[data-count-for="${key}"]`); if (cnt) cnt.textContent = `${t.value.length.toLocaleString()} / ${Number(t.maxLength).toLocaleString()}`;
      this.markDirty(sectionOf(key));
    }
  }

  onChange(e) {
    const t = e.target;
    if (t.dataset && t.dataset.paiInput === 'persona') { this.s.settings.personalityId = t.value; this.markDirty('persona'); this.renderThread(); }
    if (t.dataset && t.dataset.paiInput === 'field' && t.dataset.type === 'int') t.value = this.s.settings.model.maxTokens; // show the clamped value
  }

  onKey(e) {
    const t = e.target;
    if (t.id === 'pai-input' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (!this.s.sending) this.send(this.s.draft); return; }
    if (t.dataset && t.dataset.paiInput === 'edit' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); const v = this.s.editDraft.trim(); if (v) this.send(v, { editId: this.s.editingId }); return; }
    if (e.key === 'Escape') {
      if (this.s.editingId) { this.s.editingId = null; this.renderThread(); }
      else if (this.s.sideOpen) { this.s.sideOpen = false; this.host.querySelector('#pai-chat')?.classList.remove('side-open'); }
    }
  }

  /* ---------- small helpers ---------- */
  async copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch { const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.className = 'pai-offscreen'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); }
    this.toast('Copied.');
  }
  toast(msg) {
    const t = this.host.querySelector('#pai-toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(this.toastT); this.toastT = setTimeout(() => { t.hidden = true; }, 3800);
  }
}

let instance = null;
/** Entry point used by app.js. Safe to call on every navigation; the module mounts once and keeps its state. */
export function initPrivateAI(hostElement) {
  if (!hostElement) return null;
  if (!instance || instance.host !== hostElement) instance = new PrivateAI(hostElement);
  instance.enter();
  return instance;
}
export { esc };
