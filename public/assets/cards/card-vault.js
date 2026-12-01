/**
 * PRIVATE VOLT — CARD VAULT CONTROLLER (live backend, end-to-end encrypted)
 *
 * - Cards are encrypted in this browser (AES-256-GCM, envelope keys, see cardcrypto.js) BEFORE they are sent.
 * - Nothing sensitive is kept in sessionStorage/localStorage. The key lives only in memory and is dropped on lock/reload.
 * - Unlock, reveal, edit and delete are authorized by the server (secret code or passkey, short-lived single-use grants).
 * - CVV/CVC is optional. If you add it, it is sealed in the same encrypted "secret" blob as the card number (never sent or stored in plaintext)
 *   and is shown only after the same server-authorized reveal. The preview blob only records a yes/no flag (hasCvv).
 * - Every dynamic value is HTML-escaped; no inline styles or handlers (the site CSP forbids them).
 */
import { CARD_CATEGORIES, CARD_TYPES, CARD_NETWORKS, CARD_THEMES } from './contracts.js';
import { randomSalt, deriveKek, makeVerifier, checkVerifier, encryptCard, decryptPreview, decryptSecret, ITER } from './cardcrypto.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = (p, c = 'w-4 h-4') => `<svg class="${c}" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">${p}</svg>`;
const ICONS = {
  card: svg('<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>'),
  chip: `<svg class="w-8 h-6" viewBox="0 0 32 24" fill="none"><rect width="32" height="24" rx="4" fill="#D4AF37"/><rect x="2" y="2" width="28" height="20" rx="3" stroke="#B8860B" stroke-width="1.5"/><rect x="11" y="5" width="10" height="14" rx="2" stroke="#B8860B" stroke-width="1.5"/></svg>`,
  contactless: svg('<path d="M8.5 16.5a5 5 0 0 1 0-7"/><path d="M12 19a8.5 8.5 0 0 0 0-12"/><path d="M15.5 21.5a12 12 0 0 0 0-17"/>', 'w-5 h-5'),
  shield: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  lock: svg('<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  unlock: svg('<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>'),
  fingerprint: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 004 11m0 0c0 1.83.33 3.58.932 5.195m2.096 4.397A19.92 19.92 0 0012 21c2.146 0 4.187-.336 6.096-.957"/>', 'w-8 h-8'),
  plus: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>'),
  star: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>'),
  starFilled: '<svg class="w-4 h-4 fill-amber-400 text-amber-400" viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>',
  search: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>'),
  grid: svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>'),
  list: svg('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>'),
  eye: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>'),
  trash: svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  edit: svg('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>'),
  close: svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>'),
  activity: svg('<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'),
  tag: svg('<path stroke-linecap="round" stroke-linejoin="round" d="M7 7h.01M7 3h5a2 2 0 0 1 1.414.586l7 7a2 2 0 0 1 0 2.828l-7 7a2 2 0 0 1-2.828 0l-7-7A2 2 0 0 1 3 12V7a4 4 0 0 1 4-4z"/>'),
  archive: svg('<rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8m-9 4h4"/>'),
};
const IN = 'w-full bg-[#242B39] border border-[#343E50] rounded-lg p-2 text-white focus:outline-none focus:border-[#3985FF]';
const BTN = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#3985FF] hover:bg-[#3985FF]/90 text-white shadow-sm transition-all';
const BTN2 = 'px-3 py-1.5 rounded-lg text-xs font-medium border border-[#343E50] bg-[#242B39] text-[#A5AFBF] hover:text-[#F1F3F7] transition-all';
const PANEL = 'p-4 rounded-xl bg-[#242B39] border border-[#343E50]';
const TABS = [['dashboard', 'Dashboard', 'card'], ['all', 'All Cards', 'grid'], ['banking', 'Banking Cards', 'card'], ['digital', 'Digital Cards', 'card'], ['gift', 'Gift & Store', 'card'], ['membership', 'Membership', 'card'], ['travel', 'Travel', 'card'], ['custom', 'Custom', 'card'], ['favorites', 'Favorites', 'star'], ['archived', 'Archived', 'archive'], ['categories', 'Categories', 'tag'], ['security', 'Security Center', 'shield'], ['activity', 'Activity Log', 'activity'], ['settings', 'Settings', 'settings']];
const LIST_TABS = new Set(['all', 'banking', 'digital', 'gift', 'membership', 'travel', 'custom', 'favorites', 'archived']);
const EVENTS = { card_vault_setup: 'Card Vault encryption set up', vault_unlocked: 'Vault unlocked', vault_locked: 'Vault locked', stepup_ok: 'Verification passed', stepup_failed: 'Verification failed', stepup_denied: 'Verification blocked (cooldown/lock)', vault_cooldown: 'Cooldown after 5 failed attempts', vault_locked_out: 'Locked after 10 failed attempts', card_created: 'Card added', card_updated: 'Card updated', card_deleted: 'Card deleted', card_favorite: 'Favorite changed', card_archived: 'Card archived', card_restored: 'Card restored', card_reveal_ok: 'Card details revealed', card_reveal_denied: 'Reveal denied', card_update_denied: 'Update denied', card_delete_denied: 'Delete denied', recovery_started: 'Recovery started (48 h wait)', recovery_cancelled: 'Recovery cancelled', recovery_completed: 'Recovery completed', login_ok: 'Sign-in', login_failed: 'Sign-in failed', hold_started: 'Maintenance hold started', emergency_lockdown: 'Emergency lockdown', recovery_failed: 'Account recovery failed', passkey_added: 'Passkey added', passkey_removed: 'Passkey removed', session_revoked: 'Session revoked', sessions_revoked_others: 'Other sessions revoked', settings_secret_failed: 'Wrong secret code in settings', login_email_changed: 'Login email changed' };
const luhn = (d) => { let s = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; } return s % 10 === 0; };
const fmtT = (t) => new Date(t).toLocaleString();
const last4Of = (v) => { const d = String(v).replace(/\D/g, ''); return d.length >= 4 ? d.slice(-4) : String(v).replace(/\W/g, '').slice(-4); };
const blankForm = () => ({ nickname: '', cardholderName: '', bankName: '', network: 'visa', cardNumber: '', expiryMonth: '', expiryYear: '', cvv: '', category: 'Personal', tags: '', isFavorite: false, theme: 'obsidian', notes: '' });

export class CardVaultController {
  constructor(host) {
    this.host = host; this.kek = null; this.csrf = ''; this.busy = false; this.modal = null; this.verify = null; this.idleT = 0; this.tick = 0; this.toastT = 0;
    this.s = { view: 'loading', status: null, cards: [], loaded: false, tab: 'dashboard', q: '', sort: 'recent', mode: 'grid', activeId: null, revealed: null, audit: null, notice: null };
    this.wiz = { open: false, step: 1, typeId: 'debit', editId: null, f: blankForm() };
    try { sessionStorage.removeItem('pv_card_vault_cards'); } catch { /* legacy plaintext copy from older builds is always purged */ }
    host.addEventListener('click', (e) => { const t = e.target.closest('[data-act]'); if (t) { this.touch(); this.act(t.dataset.act, t.dataset, e); } });
    host.addEventListener('input', (e) => { if (e.target.id === 'q-cards') { this.s.q = e.target.value; const slot = host.querySelector('#vault-view-slot'); if (slot) { slot.innerHTML = this.body(); this.paint(); } } });
    host.addEventListener('change', (e) => { if (e.target.id === 'sort-cards') { this.s.sort = e.target.value; this.render(); } });
    host.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; const id = e.target.id; if (id === 'vm-secret') this.act('vm-secret'); else if (id === 'lk-pass' || id === 'lk-secret') this.act('unlock-secret'); });
  }

  // ---------- plumbing ----------
  async api(path, method = 'GET', body) {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': this.csrf }, body: body === undefined ? undefined : JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && d.error === 'unauthorized') { location.reload(); return { ok: false, status: 401, d }; }
    if (r.status === 403 && d.error === 'vault_locked' && this.s.view === 'ready') { this.kek = null; this.s.cards = []; this.s.loaded = false; this.refreshStatus(); }
    return { ok: r.ok, status: r.status, d };
  }
  val(id) { return this.host.querySelector('#' + id)?.value ?? ''; }
  setMsg(id, t) { const el = this.host.querySelector('#' + id); if (el) el.textContent = t; }
  toast(t, bad = false) { this.s.notice = { t, bad }; clearTimeout(this.toastT); this.toastT = setTimeout(() => { this.s.notice = null; this.render(); }, 8000); this.render(); }
  touch() { clearTimeout(this.idleT); if (this.kek) this.idleT = setTimeout(() => this.lock(), 10 * 60e3); }
  async init() {
    this.render();
    const me = await fetch('/api/auth/me', { credentials: 'same-origin' }); const d = await me.json().catch(() => ({}));
    if (!me.ok || !d.csrf) { this.s.view = 'error'; this.render(); return; }
    this.csrf = d.csrf; await this.refreshStatus();
  }
  async refreshStatus() {
    const r = await this.api('/api/cards/status');
    if (!r.ok) { this.s.view = 'error'; this.render(); return; }
    this.s.status = r.d; this.s.fetchedAt = Date.now();
    this.s.view = !r.d.configured ? 'setup' : this.kek && r.d.unlocked ? 'ready' : 'locked';
    if (this.s.view === 'ready' && !this.s.loaded) await this.loadCards();
    if (this.s.view !== 'ready') { this.s.cards = []; this.s.loaded = false; }
    this.render();
  }
  async loadCards() {
    const r = await this.api('/api/cards'); if (!r.ok) return;
    const out = [];
    for (const row of r.d.cards) {
      const c = { id: row.id, typeId: row.type_id, categoryId: row.category_id, network: row.network, theme: row.theme, isFavorite: !!row.is_favorite, archivedAt: row.archived_at, createdAt: row.created_at, wrappedDek: row.wrapped_dek, typeName: (CARD_TYPES.find((t) => t.id === row.type_id) || {}).name || row.type_id };
      try { Object.assign(c, await decryptPreview(this.kek, row.id, row.wrapped_dek, row.preview_blob)); } catch { Object.assign(c, { corrupt: true, nickname: 'Unreadable card', bankName: '', cardholderName: '', last4: '????', category: '', tags: [] }); }
      c.tags = Array.isArray(c.tags) ? c.tags : [];
      out.push(c);
    }
    this.s.cards = out; this.s.loaded = true;
  }
  async lock() {
    if (this.s.view === 'ready') await this.api('/api/cards/lock', 'POST', {});
    this.kek = null; this.s.cards = []; this.s.loaded = false; this.s.revealed = null; this.s.audit = null; this.modal = null; this.verify = null; this.wiz = { open: false, step: 1, typeId: 'debit', editId: null, f: blankForm() };
    clearTimeout(this.idleT); await this.refreshStatus();
  }
  async stepup(purpose, cardId, method, secret) {
    const body = { purpose, method }; if (cardId) body.card_id = cardId;
    if (method === 'secret') { if (!secret) return { ok: false, msg: 'Enter your secret code.' }; body.secret = secret; }
    else {
      const o = await this.api('/api/cards/passkey/options', 'POST', {});
      if (!o.ok || !o.d.options) return { ok: false, msg: 'No passkey is registered.' };
      try { const c = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(o.d.options) }); body.cid = o.d.cid; body.response = c.toJSON(); } catch { return { ok: false, msg: 'Passkey verification was cancelled or is not supported here.' }; }
    }
    const r = await this.api('/api/cards/stepup', 'POST', body);
    return r.ok ? { ok: true, grant: r.d.grant } : { ok: false, msg: r.d.message || 'Verification failed.' };
  }
  ask(purpose, cardId) { return new Promise((res) => { this.verify = { purpose, cardId, res }; this.render(); }); }

  // ---------- derived data ----------
  live() { return this.s.cards.filter((c) => !c.archivedAt); }
  stats() {
    const c = this.live(), has = (c2, a) => a.some((x) => c2.typeId.includes(x));
    return { total: c.length, debit: c.filter((x) => ['debit', 'virtual_debit', 'business_debit'].includes(x.typeId)).length, credit: c.filter((x) => ['credit', 'virtual_credit', 'business_credit', 'charge', 'secured_credit'].includes(x.typeId)).length, virtual: c.filter((x) => has(x, ['virtual', 'single_use', 'disposable'])).length, membership: c.filter((x) => x.categoryId === 'membership').length, favorites: c.filter((x) => x.isFavorite).length };
  }

  // ---------- rendering ----------
  render() {
    const st = this.s.status, v = this.s.view, ready = v === 'ready';
    this.host.innerHTML = `<div class="w-full space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1C2230] p-3.5 sm:p-4 rounded-xl border border-[#343E50]">
        <div class="flex items-center gap-3"><div class="w-9 h-9 rounded-lg bg-[#242B39] border border-[#343E50] flex items-center justify-center text-[#3985FF]">${ICONS.card}</div>
          <div><div class="flex items-center gap-2 flex-wrap"><h1 class="text-sm font-semibold text-[#F1F3F7] tracking-wide">Card Vault</h1>
            <span class="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-[#3985FF]/15 text-[#3985FF] border border-[#3985FF]/30">End-to-end encrypted</span>
            ${ready ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-[#20C982]/15 text-[#20C982] border border-[#20C982]/30 flex items-center gap-1">${ICONS.unlock} Unlocked</span>` : v === 'locked' ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-[#ED727C]/15 text-[#ED727C] border border-[#ED727C]/30 flex items-center gap-1">${ICONS.lock} Locked</span>` : ''}</div>
            <p class="text-[11px] text-[#A5AFBF]">Cards are encrypted in your browser. The server stores ciphertext only. CVV/CVC is optional and is encrypted the same way.</p></div></div>
        ${ready ? `<div class="flex items-center gap-2 flex-wrap"><button data-act="lock" class="${BTN2} flex items-center gap-1.5">${ICONS.lock}<span>Lock Vault</span></button><button data-act="add" class="${BTN} flex items-center gap-1.5">${ICONS.plus}<span>Add New Card</span></button></div>` : ''}
      </div>
      ${this.s.notice ? `<div class="p-3 rounded-xl border text-xs ${this.s.notice.bad ? 'bg-[#ED727C]/10 border-[#ED727C]/30 text-[#ED727C]' : 'bg-[#20C982]/10 border-[#20C982]/30 text-[#20C982]'}">${esc(this.s.notice.t)}</div>` : ''}
      ${ready ? `<div class="flex items-center gap-1.5 border-b border-[#343E50] pb-2 overflow-x-auto no-scrollbar text-xs">${TABS.map(([id, label, ic]) => `<button data-act="tab" data-id="${id}" class="px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all flex items-center gap-1.5 ${this.s.tab === id ? 'bg-[#242B39] text-[#3985FF] border border-[#343E50]' : 'text-[#A5AFBF] hover:text-[#F1F3F7] hover:bg-[#1C2230]'}"><span class="opacity-80">${ICONS[ic]}</span><span>${label}</span></button>`).join('')}</div>` : ''}
      <div id="vault-view-slot" class="space-y-4">${this.body()}</div>
    </div>${this.modals()}`;
    this.paint();
    clearInterval(this.tick);
    if (this.modal === 'recovery' && st?.recovery?.state === 'waiting') this.tick = setInterval(() => { const el = this.host.querySelector('#rec-timer'); if (el) el.textContent = this.countdown(); }, 1000);
  }
  paint() { this.host.querySelectorAll('[data-bg]').forEach((el) => { el.style.backgroundColor = el.dataset.bg; }); this.host.querySelectorAll('[data-fg]').forEach((el) => { el.style.color = el.dataset.fg; }); }
  countdown() {
    const r = this.s.status?.recovery; if (!r || r.state !== 'waiting') return '';
    const serverNow = this.s.status.serverTime + (Date.now() - this.s.fetchedAt), ms = Math.max(0, r.readyAt - serverNow), h = Math.floor(ms / 3600e3), mi = Math.floor((ms % 3600e3) / 60e3), se = Math.floor((ms % 60e3) / 1000);
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(se).padStart(2, '0')}`;
  }
  body() {
    const v = this.s.view;
    if (v === 'loading') return `<div class="${PANEL} text-center text-xs text-[#A5AFBF]">Loading Card Vault…</div>`;
    if (v === 'error') return `<div class="${PANEL} text-center text-xs text-[#ED727C]">The Card Vault service is not reachable. Reload the page, or try again later.</div>`;
    if (v === 'setup') return this.setupScreen();
    if (v === 'locked') return this.lockScreen();
    const t = this.s.tab;
    if (t === 'dashboard') return this.dashboard();
    if (LIST_TABS.has(t)) return this.management();
    return t === 'categories' ? this.categories() : t === 'security' ? this.security() : t === 'activity' ? this.activity() : this.settings();
  }
  setupScreen() {
    return `<div class="max-w-md mx-auto p-6 rounded-2xl bg-[#242B39] border border-[#343E50] space-y-3 my-6 text-xs">
      <h2 class="text-base font-bold text-[#F1F3F7] text-center">Set up Card Vault encryption</h2>
      <p class="text-[#A5AFBF]">Choose a <b class="text-white">Card Vault passphrase</b>. It encrypts your cards in this browser and is never sent to the server. It is separate from your file-vault encryption.</p>
      <div class="p-3 rounded-xl bg-[#F2AD45]/10 border border-[#F2AD45]/30 text-[#F2AD45]">If you forget this passphrase your cards <b>cannot be recovered</b> by anyone, including the 48-hour recovery.</div>
      <input id="su-pass" type="password" autocomplete="new-password" placeholder="Passphrase (14+ characters)" class="${IN}"><input id="su-pass2" type="password" autocomplete="new-password" placeholder="Repeat passphrase" class="${IN}"><input id="su-secret" type="password" autocomplete="off" placeholder="Your account secret code" class="${IN}">
      <div id="su-msg" class="text-[11px] text-[#ED727C] min-h-[1rem]"></div><button data-act="setup" class="${BTN} w-full">Create encrypted Card Vault</button></div>`;
  }
  lockScreen() {
    const st = this.s.status, blk = st.block, pk = st.passkeys > 0;
    return `<div class="max-w-md mx-auto p-6 sm:p-8 rounded-2xl bg-[#242B39] border border-[#343E50] text-center space-y-4 shadow-xl my-6">
      <div class="w-16 h-16 mx-auto rounded-2xl bg-[#1C2230] border border-[#343E50] flex items-center justify-center text-[#3985FF]">${ICONS.lock}</div>
      <div class="space-y-1"><h2 class="text-base font-bold text-[#F1F3F7]">Card Vault Locked</h2><p class="text-xs text-[#A5AFBF]">Enter your Card Vault passphrase${st.unlocked ? '.' : ' and verify yourself.'}</p></div>
      ${blk ? `<div class="p-3 rounded-xl bg-[#ED727C]/10 border border-[#ED727C]/30 text-[#ED727C] text-xs">${blk === 'locked' ? 'Too many failed attempts. The Card Vault is locked until you complete recovery (Security Center).' : `Too many failed attempts. Try again after ${esc(fmtT(st.cooldownUntil))}.`}</div>` : ''}
      <div class="space-y-2 text-left text-xs"><input id="lk-pass" type="password" autocomplete="off" placeholder="Card Vault passphrase" class="${IN}">${st.unlocked ? '' : `<input id="lk-secret" type="password" autocomplete="off" placeholder="Account secret code" class="${IN}">`}</div>
      <div id="lk-msg" class="text-[11px] text-[#ED727C] min-h-[1rem]"></div>
      <div class="space-y-2"><button data-act="unlock-secret" class="${BTN} w-full py-2.5">Unlock Card Vault</button>${pk && !st.unlocked ? `<button data-act="unlock-passkey" class="${BTN2} w-full flex items-center justify-center gap-2">${ICONS.fingerprint.replace('w-8 h-8', 'w-4 h-4')}<span>Unlock with device passkey</span></button>` : ''}
        <button data-act="recovery" class="w-full py-2 rounded-xl text-xs font-medium text-[#A5AFBF] hover:text-[#F1F3F7] transition-all">Recovery options (48 h)</button></div></div>`;
  }
  stat(l, n, c, d) { return `<div class="p-3 rounded-xl bg-[#242B39] border border-[#343E50]"><div class="text-[11px] font-medium text-[#A5AFBF]">${l}</div><div class="text-xl font-bold mt-1 font-mono" data-fg="${c}">${n}</div><div class="text-[10px] text-[#A5AFBF] mt-0.5">${d}</div></div>`; }
  dashboard() {
    const s = this.stats(), st = this.s.status, cards = this.live();
    return `<div class="space-y-4"><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">${this.stat('Total Cards', s.total, '#F1F3F7', 'Stored encrypted')}${this.stat('Debit Cards', s.debit, '#3985FF', 'Physical & virtual')}${this.stat('Credit Cards', s.credit, '#795CFF', 'Revolving accounts')}${this.stat('Virtual Cards', s.virtual, '#16B8D4', 'Online use')}${this.stat('Memberships', s.membership, '#20C982', 'Loyalty & clubs')}${this.stat('Favorite Cards', s.favorites, '#F2AD45', 'Quick access')}</div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3"><div class="md:col-span-2 ${PANEL} space-y-3"><div><h3 class="text-xs font-semibold text-[#F1F3F7] uppercase tracking-wider">Card Categories</h3><p class="text-[11px] text-[#A5AFBF]">${CARD_TYPES.length} card types across ${CARD_CATEGORIES.length} groups</p></div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">${CARD_CATEGORIES.map((c) => `<button data-act="tab" data-id="${c.id}" class="p-2.5 rounded-lg bg-[#1C2230] hover:bg-[#2B3343] border border-[#343E50] text-left transition-all"><div class="text-[10px] font-mono uppercase" data-fg="${c.color}">Group ${c.group}</div><div class="text-xs font-medium text-[#F1F3F7] mt-0.5 truncate">${esc(c.name)}</div></button>`).join('')}</div></div>
        <div class="${PANEL} space-y-3 flex flex-col justify-between"><div class="space-y-2"><div class="flex items-center justify-between"><h3 class="text-xs font-semibold text-[#F1F3F7] uppercase tracking-wider">Security Health</h3><span class="w-2 h-2 rounded-full ${st.passkeys > 0 ? 'bg-[#20C982]' : 'bg-[#F2AD45]'}"></span></div>
          <div class="space-y-1.5 text-[11px]">${[['Encryption', 'AES-256-GCM (browser)', '#20C982'], ['Device passkey', st.passkeys > 0 ? `${st.passkeys} registered` : 'None registered', st.passkeys > 0 ? '#20C982' : '#F2AD45'], ['Failed attempts', String(st.failedAttempts), st.failedAttempts ? '#F2AD45' : '#20C982'], ['CVV storage', 'Optional, encrypted', '#20C982']].map(([a, b, c]) => `<div class="flex items-center justify-between py-1 border-b border-[#343E50]/60"><span class="text-[#A5AFBF]">${a}</span><span class="font-mono" data-fg="${c}">${esc(b)}</span></div>`).join('')}</div></div>
          <button data-act="tab" data-id="security" class="w-full py-1.5 text-center text-xs font-medium rounded-lg bg-[#1C2230] text-[#3985FF] border border-[#343E50] hover:bg-[#2B3343] transition-all">Security Center &rarr;</button></div></div>
      <div class="${PANEL} space-y-3"><div class="flex items-center justify-between"><h3 class="text-xs font-semibold text-[#F1F3F7] uppercase tracking-wider">Recently Added Cards</h3>${cards.length ? `<button data-act="tab" data-id="all" class="text-xs text-[#3985FF] hover:underline">View All (${cards.length}) &rarr;</button>` : ''}</div>
        ${cards.length ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${cards.slice(0, 6).map((c) => this.tile(c)).join('')}</div>` : `<div class="p-8 text-center rounded-xl bg-[#1C2230]/70 border border-[#343E50]/70 space-y-3"><div class="text-sm font-semibold text-[#F1F3F7]">No cards added yet</div><p class="text-xs text-[#A5AFBF] max-w-sm mx-auto">Your Card Vault is empty. Add a card with the wizard; it is encrypted before it leaves this device.</p><button data-act="add" class="${BTN} inline-flex items-center gap-1.5">${ICONS.plus}<span>Add First Card</span></button></div>`}</div></div>`;
  }
  tile(c) {
    const th = CARD_THEMES.find((t) => t.id === c.theme) || CARD_THEMES[0], nw = CARD_NETWORKS.find((n) => n.id === c.network) || CARD_NETWORKS[0];
    return `<div data-act="open" data-id="${esc(c.id)}" class="group relative rounded-xl p-4 bg-gradient-to-br ${th.bgClass} border border-[#343E50] hover:border-[#3985FF]/60 transition-all cursor-pointer shadow-md overflow-hidden flex flex-col justify-between min-h-[190px] ${c.archivedAt ? 'opacity-60' : ''}">
      <div class="flex items-center justify-between"><span class="text-xs font-bold tracking-wider text-white uppercase truncate max-w-[140px]">${esc(c.bankName || c.nickname || 'Card')}</span><div class="flex items-center gap-2"><span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-black/40 text-white/90 border border-white/20">${esc(nw.badge)}</span><button data-act="fav" data-id="${esc(c.id)}" class="text-white/60 hover:text-amber-400 transition-all p-1">${c.isFavorite ? ICONS.starFilled : ICONS.star}</button></div></div>
      <div class="flex items-center gap-2 my-2">${ICONS.chip}<span class="text-white/60">${ICONS.contactless}</span></div>
      <div class="text-base sm:text-lg font-mono font-semibold tracking-widest text-white/95 drop-shadow">•••• •••• •••• ${esc(c.last4 || '••••')}</div>
      <div class="flex items-end justify-between pt-1 border-t border-white/10 text-[10px] text-white/80"><div><div class="text-[8px] uppercase tracking-wider text-white/60">Cardholder</div><div class="font-medium tracking-wide uppercase truncate max-w-[130px]">${esc(c.cardholderName || '—')}</div></div><div class="text-right"><div class="text-[8px] uppercase tracking-wider text-white/60">Expiry</div><div class="font-mono font-medium">Encrypted</div></div></div></div>`;
  }
  management() {
    const t = this.s.tab; let list = [...this.s.cards];
    list = t === 'archived' ? list.filter((c) => c.archivedAt) : list.filter((c) => !c.archivedAt);
    if (CARD_CATEGORIES.some((c) => c.id === t)) list = list.filter((c) => c.categoryId === t); else if (t === 'favorites') list = list.filter((c) => c.isFavorite);
    const q = this.s.q.trim().toLowerCase();
    if (q) list = list.filter((c) => [c.nickname, c.cardholderName, c.bankName, c.last4, c.category, ...(c.tags || [])].some((x) => String(x || '').toLowerCase().includes(q))); // searches only the decrypted preview in memory, never the full number
    if (this.s.sort === 'name') list.sort((a, b) => (a.nickname || '').localeCompare(b.nickname || '')); else if (this.s.sort === 'bank') list.sort((a, b) => (a.bankName || '').localeCompare(b.bankName || ''));
    return `<div class="space-y-3"><div class="${PANEL} !p-3 flex flex-col sm:flex-row items-center justify-between gap-2.5"><div class="relative w-full sm:w-72"><span class="absolute left-3 top-1/2 -translate-y-1/2 text-[#A5AFBF]">${ICONS.search}</span><input id="q-cards" type="text" value="${esc(this.s.q)}" placeholder="Search name, bank, tag or last 4…" class="w-full bg-[#1C2230] text-xs text-[#F1F3F7] placeholder-[#A5AFBF]/60 pl-8 pr-3 py-1.5 rounded-lg border border-[#343E50] focus:outline-none focus:border-[#3985FF]"></div>
      <div class="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end"><select id="sort-cards" class="bg-[#1C2230] text-xs text-[#F1F3F7] px-2.5 py-1.5 rounded-lg border border-[#343E50] focus:outline-none focus:border-[#3985FF]"><option value="recent" ${this.s.sort === 'recent' ? 'selected' : ''}>Recently Added</option><option value="name" ${this.s.sort === 'name' ? 'selected' : ''}>Name (A-Z)</option><option value="bank" ${this.s.sort === 'bank' ? 'selected' : ''}>Bank / Issuer</option></select>
      <div class="flex items-center rounded-lg bg-[#1C2230] border border-[#343E50] p-0.5"><button data-act="mode" data-id="grid" class="p-1 rounded ${this.s.mode === 'grid' ? 'bg-[#242B39] text-[#3985FF]' : 'text-[#A5AFBF]'}">${ICONS.grid}</button><button data-act="mode" data-id="list" class="p-1 rounded ${this.s.mode === 'list' ? 'bg-[#242B39] text-[#3985FF]' : 'text-[#A5AFBF]'}">${ICONS.list}</button></div></div></div>
      ${!list.length ? `<div class="${PANEL} p-8 text-center space-y-2"><div class="text-xs font-semibold text-[#F1F3F7]">No cards here</div><p class="text-[11px] text-[#A5AFBF]">Nothing matches this tab or search.</p></div>` : this.s.mode === 'grid' ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${list.map((c) => this.tile(c)).join('')}</div>` :
      `<div class="rounded-xl bg-[#242B39] border border-[#343E50] overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-left text-xs"><thead class="bg-[#1C2230] text-[#A5AFBF] text-[11px] border-b border-[#343E50]"><tr><th class="p-3">Card</th><th class="p-3">Type</th><th class="p-3">Issuer</th><th class="p-3">Number</th><th class="p-3 text-right">Actions</th></tr></thead><tbody class="divide-y divide-[#343E50]">${list.map((c) => `<tr class="hover:bg-[#1C2230]/50 transition-all cursor-pointer" data-act="open" data-id="${esc(c.id)}"><td class="p-3 font-medium text-[#F1F3F7]"><span class="inline-block w-2 h-2 rounded-full mr-2" data-bg="${(CARD_CATEGORIES.find((x) => x.id === c.categoryId) || {}).color || '#3985FF'}"></span>${esc(c.nickname || 'Untitled')}</td><td class="p-3 text-[#A5AFBF]">${esc(c.typeName)}</td><td class="p-3 text-[#A5AFBF]">${esc(c.bankName || '—')}</td><td class="p-3 font-mono text-[#F1F3F7]">•••• ${esc(c.last4)}</td><td class="p-3 text-right"><span class="px-2 py-1 rounded bg-[#1C2230] text-[#3985FF] text-[11px]">View &rarr;</span></td></tr>`).join('')}</tbody></table></div></div>`}</div>`;
  }
  categories() {
    const cards = this.live(), tagCount = {}, catCount = {};
    cards.forEach((c) => { (c.tags || []).forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; }); if (c.category) catCount[c.category] = (catCount[c.category] || 0) + 1; });
    return `<div class="grid grid-cols-1 md:grid-cols-2 gap-3"><div class="${PANEL} space-y-3"><h3 class="text-xs font-semibold text-[#F1F3F7]">Card Types by Group</h3><div class="space-y-2">${CARD_CATEGORIES.map((c) => `<div class="p-2.5 rounded-lg bg-[#1C2230] border border-[#343E50] flex items-center justify-between text-xs"><div class="flex items-center gap-2"><span class="w-3 h-3 rounded-full" data-bg="${c.color}"></span><span class="font-medium text-[#F1F3F7]">${esc(c.name)}</span></div><span class="font-mono text-[#A5AFBF] text-[11px]">${cards.filter((x) => x.categoryId === c.id).length} cards</span></div>`).join('')}</div></div>
      <div class="${PANEL} space-y-3"><h3 class="text-xs font-semibold text-[#F1F3F7]">Your Labels and Tags</h3><div class="flex flex-wrap gap-1.5">${Object.entries(catCount).map(([k, n]) => `<span class="px-2.5 py-1 rounded-lg text-xs bg-[#1C2230] text-[#F1F3F7] border border-[#343E50]">${esc(k)} · ${n}</span>`).join('')}${Object.entries(tagCount).map(([k, n]) => `<span class="px-2.5 py-1 rounded-lg text-xs bg-[#1C2230] text-[#A5AFBF] border border-[#343E50]">#${esc(k)} · ${n}</span>`).join('') || (Object.keys(catCount).length ? '' : '<span class="text-[11px] text-[#A5AFBF]">No labels yet. They come from the cards you add.</span>')}</div>
      <p class="text-[11px] text-[#A5AFBF] pt-2 border-t border-[#343E50]">Labels and tags are encrypted with the card, so the server cannot read them.</p></div></div>`;
  }
  security() {
    const st = this.s.status, rec = st.recovery, pk = st.passkeys;
    const blk = st.block === 'locked' ? 'Locked (recovery required)' : st.block === 'cooldown' ? 'Cooldown after failed attempts' : 'Normal';
    return `<div class="space-y-4"><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <div class="${PANEL} space-y-1"><div class="text-[11px] text-[#A5AFBF]">Vault Lock Status</div><div class="text-sm font-semibold text-[#20C982] flex items-center gap-1.5">${ICONS.unlock} Unlocked</div><p class="text-[10px] text-[#A5AFBF]">Server unlock expires ${esc(fmtT(st.unlockExpiresAt))}; the page also auto-locks after 10 minutes idle.</p></div>
      <div class="${PANEL} space-y-1"><div class="text-[11px] text-[#A5AFBF]">Verification state</div><div class="text-sm font-semibold ${st.block ? 'text-[#ED727C]' : 'text-[#20C982]'}">${blk}</div><p class="text-[10px] text-[#A5AFBF]">Failed attempts since last success: ${st.failedAttempts}. 5 → 15 min cooldown, 10 → locked until recovery.</p></div>
      <div class="${PANEL} space-y-1"><div class="text-[11px] text-[#A5AFBF]">Device passkey</div><div class="text-sm font-semibold ${pk ? 'text-[#20C982]' : 'text-[#F2AD45]'} flex items-center gap-1.5">${ICONS.fingerprint.replace('w-8 h-8', 'w-4 h-4')} ${pk ? `${pk} registered` : 'Not registered'}</div><p class="text-[10px] text-[#A5AFBF]">Browsers can't tell Face ID from a fingerprint or device PIN; the device decides.</p></div></div>
      <div class="${PANEL} space-y-3"><h3 class="text-xs font-semibold text-[#F1F3F7] uppercase tracking-wider">Passkey & Recovery</h3><div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button data-act="bio" class="p-3 rounded-lg bg-[#1C2230] border border-[#343E50] hover:bg-[#2B3343] text-left space-y-1"><div class="text-xs font-medium text-[#F1F3F7]">Register a passkey</div><p class="text-[10px] text-[#A5AFBF]">Use device biometrics or PIN to verify card access</p></button>
        <button data-act="recovery" class="p-3 rounded-lg bg-[#1C2230] border border-[#343E50] hover:bg-[#2B3343] text-left space-y-1"><div class="text-xs font-medium text-[#F1F3F7]">48-hour recovery</div><p class="text-[10px] text-[#A5AFBF]">${rec.state === 'waiting' ? `In progress · ready ${esc(fmtT(rec.readyAt))}` : rec.state === 'ready' ? 'Ready to complete' : 'Not requested'}</p></button>
        <button data-act="lock" class="p-3 rounded-lg bg-[#1C2230] border border-[#343E50] hover:bg-[#2B3343] text-left space-y-1"><div class="text-xs font-medium text-[#ED727C]">Lock Vault now</div><p class="text-[10px] text-[#A5AFBF]">Drops the key and the server unlock</p></button></div></div></div>`;
  }
  activity() {
    const a = this.s.audit;
    if (!a) { if (!this.s.auditLoading) this.loadAudit(); return `<div class="${PANEL} text-center text-xs text-[#A5AFBF]">Loading activity…</div>`; }
    const row = (t, e, x) => `<tr><td class="p-2.5 text-[#A5AFBF] whitespace-nowrap">${esc(fmtT(t))}</td><td class="p-2.5 text-[#F1F3F7]">${esc(EVENTS[e] || e)}</td><td class="p-2.5 font-mono text-[#A5AFBF]">${esc(x || '')}</td></tr>`;
    const tbl = (title, rows) => `<div class="rounded-xl bg-[#242B39] border border-[#343E50] overflow-hidden"><div class="px-4 py-3 border-b border-[#343E50] text-xs font-semibold text-[#F1F3F7]">${title}</div><div class="overflow-x-auto max-h-96"><table class="w-full text-left text-xs"><tbody class="divide-y divide-[#343E50]">${rows || `<tr><td class="p-4 text-[#A5AFBF]">No events yet.</td></tr>`}</tbody></table></div></div>`;
    return `<div class="space-y-4"><p class="text-[11px] text-[#A5AFBF]">Append-only server records. They contain event names, times and card ids only, never card data.</p>${tbl('Card Vault events', a.card.map((r) => row(r.at, r.event, [r.card_id ? r.card_id.slice(0, 8) : '', r.detail].filter(Boolean).join(' · '))).join(''))}${tbl('Account security events', a.account.map((r) => row(r.at, r.event, '')).join(''))}</div>`;
  }
  async loadAudit() { this.s.auditLoading = true; const r = await this.api('/api/cards/audit'); this.s.auditLoading = false; if (r.ok) { this.s.audit = r.d; this.render(); } }
  settings() {
    const rows = [['Encryption', 'AES-256-GCM, authenticated, random 96-bit IV per encryption'], ['Key derivation', `PBKDF2-SHA-256 (${ITER.toLocaleString()} iterations) + HKDF, separate salt from file encryption`], ['Per-card keys', 'A fresh random key wraps every save'], ['Auto-lock', '10 minutes idle (page) and 10 minutes (server)'], ['CVV/CVC', 'Optional. Encrypted in your browser together with the card number; shown only after verification'], ['Export / cloud backup', 'Not available in this version']];
    return `<div class="space-y-4 max-w-3xl"><div class="${PANEL} space-y-2"><h3 class="text-xs font-semibold text-[#F1F3F7]">Card Vault Settings</h3>${rows.map(([a, b]) => `<div class="p-2 rounded-lg bg-[#1C2230] border border-[#343E50] text-xs flex items-start justify-between gap-3"><span class="font-medium text-[#F1F3F7] shrink-0">${a}</span><span class="text-[#A5AFBF] text-right">${esc(b)}</span></div>`).join('')}</div></div>`;
  }

  // ---------- modals ----------
  modals() { return `${this.wiz.open ? this.wizardModal() : ''}${this.modal === 'details' ? this.detailsModal() : ''}${this.modal === 'bio' ? this.bioModal() : ''}${this.modal === 'recovery' ? this.recoveryModal() : ''}${this.verify ? this.verifyModal() : ''}`; }
  shell(title, sub, inner, closeAct, wide = 'max-w-lg') { return `<div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"><div class="w-full ${wide} bg-[#1C2230] border border-[#343E50] rounded-2xl shadow-2xl overflow-hidden my-auto animate-fadeIn flex flex-col max-h-[92vh]"><div class="px-5 py-4 border-b border-[#343E50] flex items-center justify-between shrink-0"><div><div class="text-[10px] font-mono text-[#3985FF] uppercase">${esc(sub)}</div><h2 class="text-sm font-bold text-[#F1F3F7]">${esc(title)}</h2></div><button data-act="${closeAct}" class="p-1.5 rounded-lg text-[#A5AFBF] hover:text-[#F1F3F7]">${ICONS.close}</button></div><div class="p-5 overflow-y-auto space-y-4 flex-1">${inner}</div></div></div>`; }
  verifyModal() {
    const v = this.verify, pk = this.s.status?.passkeys > 0, what = { reveal: 'reveal this card', modify: 'save changes to this card', delete: 'delete this card' }[v.purpose];
    return `<div class="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"><div class="w-full max-w-md bg-[#1C2230] border border-[#343E50] rounded-2xl shadow-2xl p-5 space-y-4 animate-fadeIn text-center"><div class="w-12 h-12 mx-auto rounded-full bg-[#3985FF]/10 border border-[#3985FF]/30 flex items-center justify-center text-[#3985FF]">${ICONS.shield}</div>
      <div class="space-y-1"><h3 class="text-sm font-bold text-white">Verify it's you</h3><p class="text-xs text-[#A5AFBF]">To ${esc(what)}, the server needs a fresh verification. It authorizes one action for about 60 seconds.</p></div>
      <input id="vm-secret" type="password" autocomplete="off" placeholder="Account secret code" class="${IN} text-left"><div id="vm-msg" class="text-[11px] text-[#ED727C] min-h-[1rem]"></div>
      <div class="space-y-2"><button data-act="vm-secret" class="${BTN} w-full">Verify with secret code</button>${pk ? `<button data-act="vm-passkey" class="${BTN2} w-full">Verify with device passkey</button>` : ''}<button data-act="vm-cancel" class="w-full py-1.5 text-xs text-[#A5AFBF] hover:text-white">Cancel</button></div></div></div>`;
  }
  detailsModal() {
    const c = this.s.cards.find((x) => x.id === this.s.activeId); if (!c) return '';
    const r = this.s.revealed && this.s.revealed.id === c.id ? this.s.revealed : null, row = (a, b) => `<div class="p-2.5 flex items-center justify-between gap-3"><span class="text-[#A5AFBF]">${a}</span><span class="text-white text-right break-all">${b}</span></div>`;
    const grp = (n) => esc(String(n).replace(/\D/g, '').length >= 12 ? String(n).replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim() : n);
    const cvvRow = c.hasCvv || (r && r.cvv) ? row('CVV / CVC', r ? `<span class="font-mono">${esc(r.cvv || '—')}</span>` : 'Hidden') : '';
    return this.shell(c.nickname || 'Card', 'Card Details', `<div class="max-w-sm mx-auto w-full">${this.tile(c)}</div>
      <div class="rounded-xl bg-[#242B39] border border-[#343E50] divide-y divide-[#343E50] text-xs">${row('Type', esc(c.typeName))}${row('Cardholder', esc(c.cardholderName || '—'))}${row('Number', r ? `<span class="font-mono">${grp(r.cardNumber)}</span>` : `<span class="font-mono">•••• ${esc(c.last4)}</span>`)}${row('Expires', r ? `<span class="font-mono">${r.expiryMonth && r.expiryYear ? esc(r.expiryMonth + '/' + r.expiryYear) : '—'}</span>` : 'Hidden')}${cvvRow}${row('Category', esc(c.category || '—'))}${row('Tags', esc((c.tags || []).join(', ') || '—'))}${r && r.notes ? row('Notes', esc(r.notes)) : ''}${row('Status', c.archivedAt ? 'Archived' : 'Active')}</div>
      ${r ? `<p class="text-[10px] text-[#A5AFBF]">Hides automatically after 30 seconds. This timer is a convenience; access is enforced by the server.</p>` : ''}
      ${c.corrupt ? `<div class="p-3 rounded-xl bg-[#ED727C]/10 border border-[#ED727C]/30 text-[#ED727C] text-xs">This card failed its integrity check (wrong key or tampered data). It cannot be revealed.</div>` : ''}
      <div class="space-y-2">${c.corrupt ? '' : `<button data-act="${r ? 'hide' : 'reveal'}" data-id="${esc(c.id)}" class="${BTN} w-full py-2 flex items-center justify-center gap-1.5">${ICONS.eye}<span>${r ? 'Hide details' : 'Reveal sensitive details'}</span></button>`}
        <div class="grid grid-cols-2 gap-2">${c.corrupt ? '' : `<button data-act="edit" data-id="${esc(c.id)}" class="${BTN2} flex items-center justify-center gap-1.5">${ICONS.edit}<span>Edit</span></button>`}<button data-act="${c.archivedAt ? 'restore' : 'archive'}" data-id="${esc(c.id)}" class="${BTN2} flex items-center justify-center gap-1.5">${ICONS.archive}<span>${c.archivedAt ? 'Restore' : 'Archive'}</span></button><button data-act="delete" data-id="${esc(c.id)}" class="py-2 rounded-xl text-xs font-medium border border-[#ED727C]/40 text-[#ED727C] hover:bg-[#ED727C]/10 flex items-center justify-center gap-1.5">${ICONS.trash}<span>Delete</span></button><button data-act="close-modal" class="${BTN2}">Close</button></div></div>`, 'close-modal');
  }
  bioModal() {
    return this.shell('Register a device passkey', 'Passkey', `<p class="text-xs text-[#A5AFBF]">A passkey lets your device (fingerprint, face, or its PIN/pattern, whichever the device allows) verify card access. The browser cannot tell which one is used, so this is device authentication, not “biometric-only”.</p>
      <div class="p-3 rounded-xl bg-[#F2AD45]/10 border border-[#F2AD45]/30 text-[#F2AD45] text-[11px]">Important: once any passkey is registered, your normal sign-in also requires it. Keep access to the device.</div>
      <input id="bio-secret" type="password" autocomplete="off" placeholder="Account secret code" class="${IN}"><div id="bio-msg" class="text-[11px] text-[#ED727C] min-h-[1rem]"></div><button data-act="bio-add" class="${BTN} w-full">Register passkey</button>`, 'close-modal', 'max-w-md');
  }
  recoveryModal() {
    const st = this.s.status, r = st.recovery, pk = st.passkeys > 0;
    let inner = `<div class="p-3.5 rounded-xl bg-[#F2AD45]/10 border border-[#F2AD45]/30 text-[#F2AD45] text-[11px] space-y-1"><div class="font-semibold text-xs">What recovery does and does not do</div><p>It lifts a Card Vault lock after a 48-hour wait, then revokes all sessions. It <b>cannot</b> recover your Card Vault passphrase or decrypt cards. Optionally it can reset the vault (deletes all cards) so you can start over.</p></div>`;
    if (r.state === 'waiting') inner += `<div class="${PANEL} text-xs space-y-1"><div class="flex justify-between"><span class="text-[#A5AFBF]">Ready at (server time)</span><span class="text-white">${esc(fmtT(r.readyAt))}</span></div><div class="flex justify-between"><span class="text-[#A5AFBF]">Time left</span><span id="rec-timer" class="font-mono text-white">${this.countdown()}</span></div></div><button data-act="rec-cancel" class="${BTN2} w-full">Cancel recovery</button>`;
    else if (r.state === 'ready') inner += `<input id="rec-secret" type="password" autocomplete="off" placeholder="Account secret code" class="${IN}">${pk ? '<p class="text-[11px] text-[#A5AFBF]">Your device passkey will also be requested.</p>' : ''}<label class="flex items-center gap-2 text-xs text-white"><input type="checkbox" id="rec-reset" class="w-4 h-4 rounded"> Also reset the Card Vault (permanently deletes all cards)</label><button data-act="rec-complete" class="${BTN} w-full">Complete recovery and sign out everywhere</button><button data-act="rec-cancel" class="${BTN2} w-full">Cancel recovery</button>`;
    else inner += `<input id="rec-secret" type="password" autocomplete="off" placeholder="Account secret code" class="${IN}"><button data-act="rec-start" class="${BTN} w-full">Start 48-hour recovery</button><p class="text-[10px] text-[#A5AFBF]">You will get an email, and you can cancel any time during the wait.</p>`;
    return this.shell('48-hour Recovery', 'Recovery', `${inner}<div id="rec-msg" class="text-[11px] text-[#ED727C] min-h-[1rem]"></div>`, 'close-modal', 'max-w-md');
  }

  // ---------- add / edit wizard ----------
  wizardModal() {
    const w = this.wiz, f = w.f, type = CARD_TYPES.find((t) => t.id === w.typeId) || CARD_TYPES[0], banking = type.formType === 'banking', yr = new Date().getFullYear();
    const step = w.step, steps = { 1: this.wiz1(), 2: this.wiz2(type, banking, yr), 3: this.wiz3(), 4: this.wiz4() };
    return `<div class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"><div class="w-full max-w-2xl bg-[#1C2230] border border-[#343E50] rounded-2xl shadow-2xl overflow-hidden my-auto animate-fadeIn flex flex-col max-h-[90vh]">
      <div class="px-5 py-4 border-b border-[#343E50] flex items-center justify-between shrink-0"><div><div class="text-[11px] font-mono text-[#3985FF] uppercase tracking-wider">${w.editId ? 'Edit card · ' : ''}Step ${step} of 4</div><h2 class="text-sm font-bold text-[#F1F3F7]">${['', 'Select Card Type', `Card Information (${esc(type.name)})`, 'Organization & Tags', 'Appearance & Live Preview'][step]}</h2></div><button data-act="wiz-close" class="p-1.5 rounded-lg text-[#A5AFBF] hover:text-[#F1F3F7] hover:bg-[#242B39]">${ICONS.close}</button></div>
      <div class="p-5 overflow-y-auto space-y-4 flex-1">${steps[step]}</div>
      <div class="px-5 py-3 border-t border-[#343E50] bg-[#171B25] shrink-0 space-y-2"><div id="wiz-msg" class="text-[11px] text-[#ED727C] min-h-[1rem]"></div><div class="flex items-center justify-between"><button data-act="wiz-prev" class="${BTN2} ${step === 1 || (w.editId && step === 2) ? 'invisible' : ''}">&larr; Back</button><div class="flex items-center gap-1">${[1, 2, 3, 4].map((s) => `<span class="w-2 h-2 rounded-full ${s === step ? 'bg-[#3985FF]' : 'bg-[#343E50]'}"></span>`).join('')}</div><button data-act="wiz-next" class="${BTN} px-4">${step === 4 ? (w.editId ? 'Save Changes' : 'Save Card') : 'Continue &rarr;'}</button></div></div></div></div>`;
  }
  wiz1() {
    return `<div class="space-y-3"><input type="text" id="wiz-type-q" placeholder="Search card types…" class="${IN} text-xs"><div class="space-y-3 max-h-[50vh] overflow-y-auto pr-1">${CARD_CATEGORIES.map((cat) => { const ts = CARD_TYPES.filter((t) => t.categoryId === cat.id); return `<div class="space-y-1.5"><div class="text-[11px] font-mono uppercase tracking-wider font-semibold" data-fg="${cat.color}">Group ${cat.group} — ${esc(cat.name)} (${ts.length})</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">${ts.map((t) => `<button data-act="wiz-type" data-id="${t.id}" class="p-2.5 rounded-xl border text-left transition-all ${this.wiz.typeId === t.id ? 'bg-[#2B3343] border-[#3985FF] ring-1 ring-[#3985FF]' : 'bg-[#242B39] border-[#343E50] hover:border-[#3985FF]/40'}"><div class="text-xs font-semibold text-white">${esc(t.name)}</div><div class="text-[10px] text-[#A5AFBF] truncate mt-0.5">${esc(t.description)}</div></button>`).join('')}</div></div>`; }).join('')}</div></div>`;
  }
  wiz2(type, banking, yr) {
    const f = this.wiz.f, inp = (id, label, v, ph, extra = '') => `<div ${extra}><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">${label}</label><input type="text" id="wiz-${id}" value="${esc(v)}" placeholder="${esc(ph)}" maxlength="60" autocomplete="off" class="${IN}"></div>`;
    const months = ['', ...Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))], years = ['', ...Array.from({ length: 17 }, (_, i) => String(yr - 1 + i))];
    const sel = (id, opts, cur) => `<select id="wiz-${id}" class="${IN}">${opts.map((o) => `<option value="${o}" ${cur === o ? 'selected' : ''}>${o || '—'}</option>`).join('')}</select>`;
    return `<div class="space-y-3 text-xs"><div class="${PANEL} !p-3 flex items-center justify-between"><div><span class="text-[10px] font-mono text-[#3985FF] uppercase">Selected Card Type</span><div class="text-xs font-bold text-white">${esc(type.name)}</div></div><span class="px-2 py-0.5 rounded text-[10px] font-mono bg-[#1C2230] text-[#A5AFBF] border border-[#343E50]">${esc(type.formType.toUpperCase())}</span></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${inp('nickname', 'Card Nickname / Title', f.nickname, 'e.g. Daily spending')}${inp('bankName', banking ? 'Bank / Financial Institution' : 'Issuer / Organization', f.bankName, 'Issuer name')}${inp('cardholderName', banking ? 'Cardholder Name' : 'Member / Holder Name', f.cardholderName, 'Name as printed')}
      <div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">Card Network</label><select id="wiz-network" class="${IN}">${CARD_NETWORKS.map((n) => `<option value="${n.id}" ${f.network === n.id ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></div>
      <div class="sm:col-span-2"><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">${banking ? 'Card Number' : 'Card / Member / Voucher Identifier'}</label><input type="text" id="wiz-cardNumber" value="${esc(f.cardNumber)}" inputmode="numeric" maxlength="40" autocomplete="off" placeholder="${banking ? '12–19 digits' : 'Identifier'}" class="${IN} font-mono"></div>
      <div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">Expiry Month${banking ? '' : ' (optional)'}</label>${sel('expiryMonth', months, f.expiryMonth)}</div><div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">Expiry Year${banking ? '' : ' (optional)'}</label>${sel('expiryYear', years, f.expiryYear)}</div>
      ${banking ? `<div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">CVV / CVC (optional)</label><input type="password" id="wiz-cvv" value="${esc(f.cvv)}" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="3 or 4 digits" class="${IN} font-mono"></div>` : ''}</div>
      <div class="p-3 rounded-xl bg-[#F2AD45]/10 border border-[#F2AD45]/30 flex items-center gap-2.5 text-[#F2AD45]">${ICONS.shield}<div class="text-[11px]"><span class="font-semibold">CVV is optional.</span> If you add it, it is encrypted in this browser together with the card number and is shown only after you verify. Keeping the CVV next to the full number means anyone who gets into this vault could use the card, so protect your passphrase.</div></div></div>`;
  }
  wiz3() {
    const f = this.wiz.f;
    return `<div class="space-y-3 text-xs"><div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">Label</label><select id="wiz-category" class="${IN}">${['Personal', 'Business', 'Emergency', 'Travel', 'Subscriptions'].map((c) => `<option ${f.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">Tags (comma separated, up to 10)</label><input type="text" id="wiz-tags" value="${esc(f.tags)}" maxlength="200" placeholder="e.g. Primary, Online" class="${IN}"></div>
      <label class="flex items-center gap-2 cursor-pointer"><input type="checkbox" id="wiz-isFavorite" ${f.isFavorite ? 'checked' : ''} class="w-4 h-4 rounded"><span class="text-xs text-white">Add to Favorites</span></label>
      <div><label class="block text-[11px] font-medium text-[#A5AFBF] mb-1">Encrypted Notes (optional)</label><textarea id="wiz-notes" rows="3" maxlength="500" class="${IN}">${esc(f.notes)}</textarea></div></div>`;
  }
  wiz4() {
    const f = this.wiz.f, prev = { id: 'preview', bankName: f.bankName, nickname: f.nickname, cardholderName: f.cardholderName, last4: f.cardNumber ? last4Of(f.cardNumber) : '', network: f.network, theme: f.theme, isFavorite: f.isFavorite };
    return `<div class="space-y-4"><div class="max-w-sm mx-auto"><div class="text-[11px] font-mono text-[#A5AFBF] mb-1 text-center">Live Preview (number is masked)</div>${this.tile(prev).replace('data-act="open"', '').replace('data-act="fav"', '')}</div><div class="space-y-2"><label class="block text-[11px] font-medium text-[#A5AFBF]">Card Theme</label><div class="grid grid-cols-2 sm:grid-cols-4 gap-2">${CARD_THEMES.map((t) => `<button data-act="wiz-theme" data-id="${t.id}" class="p-2 rounded-lg border text-left transition-all ${f.theme === t.id ? 'bg-[#2B3343] border-[#3985FF] text-white ring-1 ring-[#3985FF]' : 'bg-[#242B39] border-[#343E50] text-[#A5AFBF] hover:text-white'}"><div class="w-full h-4 rounded mb-1 bg-gradient-to-r ${t.bgClass}"></div><div class="text-[11px] font-medium truncate">${esc(t.name)}</div></button>`).join('')}</div></div></div>`;
  }
  collect() {
    const f = this.wiz.f, g = (id) => this.host.querySelector('#wiz-' + id);
    for (const k of ['nickname', 'bankName', 'cardholderName', 'network', 'cardNumber', 'expiryMonth', 'expiryYear', 'cvv', 'category', 'tags', 'notes']) if (g(k)) f[k] = g(k).value;
    if (g('isFavorite')) f.isFavorite = g('isFavorite').checked;
  }
  validate(f, type) {
    const raw = f.cardNumber.trim(), banking = type.formType === 'banking';
    if (!raw) return 'Enter the card number or identifier.';
    if (banking) { const d = raw.replace(/[\s-]/g, ''); if (!/^\d{12,19}$/.test(d)) return 'The card number must be 12–19 digits.'; if (f.network !== 'other' && !luhn(d)) return 'That card number looks wrong. Check the digits.'; if (!f.expiryMonth || !f.expiryYear) return 'Choose the expiry month and year.'; if (f.cvv.trim() && !/^\d{3,4}$/.test(f.cvv.trim())) return 'The CVV/CVC must be 3 or 4 digits (or leave it empty).'; }
    else if (!/^[\w .\/#-]{4,40}$/.test(raw)) return 'The identifier must be 4–40 characters (letters, digits, space . / # -).';
    if (!!f.expiryMonth !== !!f.expiryYear) return 'Choose both expiry month and year, or leave both empty.';
    return null;
  }

  // ---------- actions ----------
  async act(a, d = {}, ev) {
    const w = this.wiz, byId = (id) => this.s.cards.find((c) => c.id === id);
    if (a === 'tab') { this.s.tab = d.id; this.s.q = ''; if (d.id === 'activity') this.s.audit = null; return this.render(); }
    if (a === 'mode') { this.s.mode = d.id; return this.render(); }
    if (a === 'close-modal') { this.modal = null; this.s.revealed = null; return this.render(); }
    if (a === 'lock') return this.lock();
    if (a === 'add') { this.wiz = { open: true, step: 1, typeId: 'debit', editId: null, f: blankForm() }; return this.render(); }
    if (a === 'setup') return this.doSetup();
    if (a === 'unlock-secret') return this.doUnlock('secret');
    if (a === 'unlock-passkey') return this.doUnlock('passkey');
    if (a === 'recovery') { this.modal = 'recovery'; return this.render(); }
    if (a === 'bio') { this.modal = 'bio'; return this.render(); }
    if (a === 'bio-add') return this.addPasskey();
    if (a === 'rec-start' || a === 'rec-cancel' || a === 'rec-complete') return this.recoveryAction(a);
    if (a === 'open') { this.s.activeId = d.id; this.s.revealed = null; this.modal = 'details'; return this.render(); }
    if (a === 'hide') { this.s.revealed = null; return this.render(); }
    if (a === 'fav') { const c = byId(d.id); if (!c) return; ev?.stopPropagation(); const r = await this.api(`/api/cards/${c.id}`, 'PATCH', { is_favorite: !c.isFavorite }); if (r.ok) { c.isFavorite = !c.isFavorite; this.render(); } return; }
    if (a === 'archive' || a === 'restore') { const r = await this.api(`/api/cards/${d.id}`, 'PATCH', { archived: a === 'archive' }); if (r.ok) { await this.loadCards(); this.modal = null; this.toast(a === 'archive' ? 'Card archived.' : 'Card restored.'); } return; }
    if (a === 'reveal') return this.doReveal(byId(d.id));
    if (a === 'edit') return this.doEdit(byId(d.id));
    if (a === 'delete') return this.doDelete(byId(d.id));
    if (a === 'vm-cancel') { const v = this.verify; this.verify = null; this.render(); return v?.res(null); }
    if (a === 'vm-secret' || a === 'vm-passkey') {
      const v = this.verify; if (!v || this.busy) return; this.busy = true; this.setMsg('vm-msg', 'Verifying…');
      const r = await this.stepup(v.purpose, v.cardId, a === 'vm-secret' ? 'secret' : 'passkey', this.val('vm-secret')); this.busy = false;
      if (!r.ok) { this.setMsg('vm-msg', r.msg); if (/locked|cooldown|Too many/i.test(r.msg)) this.refreshStatus(); return; }
      this.verify = null; this.render(); return v.res(r.grant);
    }
    if (a === 'wiz-close') { this.wiz.open = false; return this.render(); }
    if (a === 'wiz-type') { w.typeId = d.id; const t = CARD_TYPES.find((x) => x.id === d.id); if (t?.defaultNetwork) w.f.network = t.defaultNetwork; return this.render(); }
    if (a === 'wiz-theme') { this.collect(); w.f.theme = d.id; return this.render(); }
    if (a === 'wiz-prev') { this.collect(); w.step = Math.max(w.editId ? 2 : 1, w.step - 1); return this.render(); }
    if (a === 'wiz-next') {
      this.collect(); const type = CARD_TYPES.find((t) => t.id === w.typeId);
      if (w.step === 2) { const e = this.validate(w.f, type); if (e) return this.setMsg('wiz-msg', e); }
      if (w.step < 4) { w.step++; return this.render(); }
      return this.saveWizard(type);
    }
  }
  async doSetup() {
    if (this.busy) return; const p1 = this.val('su-pass'), p2 = this.val('su-pass2'), sec = this.val('su-secret');
    if (p1.length < 14) return this.setMsg('su-msg', 'Use a passphrase of at least 14 characters.');
    if (p1 !== p2) return this.setMsg('su-msg', 'The passphrases do not match.');
    if (!sec) return this.setMsg('su-msg', 'Enter your account secret code.');
    this.busy = true; this.setMsg('su-msg', 'Deriving key… (a few seconds)');
    try {
      const salt = randomSalt(), kek = await deriveKek(p1, salt), verify = await makeVerifier(kek);
      const r = await this.api('/api/cards/setup', 'POST', { salt, verify, secret: sec });
      if (!r.ok) return this.setMsg('su-msg', r.d.message || 'Setup failed.');
      this.kek = kek; this.touch(); await this.refreshStatus();
    } finally { this.busy = false; }
  }
  async doUnlock(method) {
    if (this.busy) return; const st = this.s.status, pass = this.val('lk-pass');
    if (!pass) return this.setMsg('lk-msg', 'Enter your Card Vault passphrase.');
    this.busy = true; this.setMsg('lk-msg', 'Checking…');
    try {
      const kek = await deriveKek(pass, st.kdf.salt, st.kdf.iter);
      if (!(await checkVerifier(kek, st.kdf.verify))) return this.setMsg('lk-msg', 'Wrong Card Vault passphrase.');
      if (!st.unlocked) { const r = await this.stepup('unlock', null, method, this.val('lk-secret')); if (!r.ok) { this.setMsg('lk-msg', r.msg); this.refreshStatus(); return; } }
      this.kek = kek; this.touch(); await this.refreshStatus();
    } catch { this.setMsg('lk-msg', 'Could not unlock. Try again.'); } finally { this.busy = false; }
  }
  async fetchSecret(c) {
    const g = await this.ask('reveal', c.id); if (!g) return null;
    const r = await this.api(`/api/cards/${c.id}/reveal`, 'POST', { grant: g });
    if (!r.ok) { this.toast(r.d.message || 'Reveal was denied.', true); return null; }
    try { return await decryptSecret(this.kek, c.id, c.wrappedDek, r.d.secret_blob); } catch { this.toast('The card failed its integrity check.', true); return null; }
  }
  async doReveal(c) {
    if (!c) return; const s = await this.fetchSecret(c); if (!s) return;
    this.s.revealed = { id: c.id, ...s }; this.render();
    clearTimeout(this.revT); this.revT = setTimeout(() => { this.s.revealed = null; this.render(); }, 30000);
  }
  async doEdit(c) {
    if (!c) return; const s = await this.fetchSecret(c); if (!s) return;
    this.wiz = { open: true, step: 2, typeId: c.typeId, editId: c.id, f: { nickname: c.nickname || '', cardholderName: c.cardholderName || '', bankName: c.bankName || '', network: c.network, cardNumber: s.cardNumber || '', expiryMonth: s.expiryMonth || '', expiryYear: s.expiryYear || '', cvv: s.cvv || '', category: c.category || 'Personal', tags: (c.tags || []).join(', '), isFavorite: c.isFavorite, theme: c.theme, notes: s.notes || '' } };
    this.modal = null; this.render();
  }
  async doDelete(c) {
    if (!c || !window.confirm('Delete this card permanently? This cannot be undone.')) return;
    const g = await this.ask('delete', c.id); if (!g) return;
    const r = await this.api(`/api/cards/${c.id}`, 'DELETE', { grant: g });
    if (!r.ok) return this.toast(r.d.message || 'Delete failed.', true);
    await this.loadCards(); this.modal = null; this.s.revealed = null; this.toast('Card deleted.');
  }
  async saveWizard(type) {
    if (this.busy) return; const w = this.wiz, f = w.f, id = w.editId || crypto.randomUUID();
    let grant = null;
    if (w.editId) { grant = await this.ask('modify', id); if (!grant) return; }
    this.busy = true; this.setMsg('wiz-msg', 'Encrypting and saving…');
    try {
      const banking = type.formType === 'banking', num = banking ? f.cardNumber.replace(/[\s-]/g, '') : f.cardNumber.trim();
      const cvv = banking ? f.cvv.trim() : '';
      const tags = f.tags.split(',').map((t) => t.trim().slice(0, 24)).filter(Boolean).slice(0, 10);
      const preview = { nickname: (f.nickname.trim() || type.name).slice(0, 60), bankName: f.bankName.trim().slice(0, 60), cardholderName: f.cardholderName.trim().slice(0, 60), last4: last4Of(num), category: f.category, tags, hasCvv: !!cvv };
      const secret = { cardNumber: num, expiryMonth: f.expiryMonth, expiryYear: f.expiryYear, cvv, notes: f.notes.slice(0, 500) };
      const enc = await encryptCard(this.kek, id, preview, secret);
      const payload = { network: f.network, theme: f.theme, is_favorite: !!f.isFavorite, preview: enc.preview, secret: enc.secret, wrapped_dek: enc.wrapped_dek };
      const r = w.editId ? await this.api(`/api/cards/${id}`, 'PUT', { ...payload, grant }) : await this.api('/api/cards', 'POST', { ...payload, id, type_id: type.id });
      if (!r.ok) return this.setMsg('wiz-msg', r.d.message || 'Could not save the card.');
      await this.loadCards(); this.wiz.open = false; this.s.tab = this.s.tab === 'dashboard' ? 'dashboard' : 'all'; this.toast(w.editId ? 'Card updated (encrypted).' : 'Card saved (encrypted).');
    } catch { this.setMsg('wiz-msg', 'Encryption failed. Nothing was saved.'); } finally { this.busy = false; }
  }
  async addPasskey() {
    const secret = this.val('bio-secret'); if (!secret) return this.setMsg('bio-msg', 'Enter your account secret code.');
    const o = await this.api('/api/passkey/register/options', 'POST', { secret }); if (!o.ok) return this.setMsg('bio-msg', o.d.message || 'Could not start passkey setup.');
    let cred; try { cred = await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(o.d) }); } catch { return this.setMsg('bio-msg', 'Passkey creation was cancelled or is not supported here.'); }
    const v = await this.api('/api/passkey/register/verify', 'POST', cred.toJSON()); if (!v.ok) return this.setMsg('bio-msg', v.d.message || 'The passkey could not be verified.');
    this.modal = null; await this.refreshStatus(); this.toast('Passkey registered. Sign-in now also requires it.');
  }
  async recoveryAction(a) {
    if (this.busy) return; this.busy = true;
    try {
      if (a === 'rec-start') { const r = await this.api('/api/cards/recovery/start', 'POST', { secret: this.val('rec-secret') }); if (!r.ok) return this.setMsg('rec-msg', r.d.message || 'Could not start recovery.'); await this.refreshStatus(); return; }
      if (a === 'rec-cancel') { await this.api('/api/cards/recovery/cancel', 'POST', {}); await this.refreshStatus(); return; }
      const body = { secret: this.val('rec-secret'), confirm: true, reset: !!this.host.querySelector('#rec-reset')?.checked };
      if (this.s.status.passkeys > 0) { const o = await this.api('/api/cards/passkey/options', 'POST', {}); try { const c = await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(o.d.options) }); body.cid = o.d.cid; body.response = c.toJSON(); } catch { return this.setMsg('rec-msg', 'Passkey verification was cancelled.'); } }
      const r = await this.api('/api/cards/recovery/complete', 'POST', body); if (!r.ok) return this.setMsg('rec-msg', r.d.message || 'Recovery could not be completed.');
      this.kek = null; location.href = '/';
    } finally { this.busy = false; }
  }
}

export function initCardVault(hostElement) {
  const c = new CardVaultController(hostElement);
  c.init();
  return c;
}
