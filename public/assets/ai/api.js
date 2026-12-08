/**
 * PRIVATE AI — API client. The only file that talks to /api/private-ai/*.
 *
 * - Uses the existing Vault session cookie and its X-CSRF token (same as Card Vault). No new auth, no API keys in the browser.
 * - Nothing is simulated. If the backend is not deployed, the Vault's generic 404 ({"error":"not_found"}) or 405/501 comes back
 *   and is turned into a NotConnectedError, which the UI shows as a genuine "not connected" state.
 * - Backend convention: a real "missing conversation" must answer 404 with a specific code ("chat_not_found"), never the generic "not_found".
 */
import { ENDPOINTS, normalizeSettings } from './contracts.js';

export class NotConnectedError extends Error {
  constructor(status) { super('Private AI is not connected yet.'); this.name = 'NotConnectedError'; this.status = status; }
}
export class ApiError extends Error {
  constructor(code, status, message) { super(message || friendly(code, status)); this.name = 'ApiError'; this.code = code; this.status = status; }
}
const friendly = (code, status) => code === 'network' ? 'Network error. Check your connection and try again.'
  : status === 429 ? 'Too many requests. Wait a moment and try again.'
  : status === 503 ? 'The service is unavailable right now.'
  : status === 403 ? 'This request was refused.'
  : 'Something went wrong.';

let csrf = '';
let session = null;

/** Reads the current Vault session (also refreshes the CSRF token). Redirects to sign-in if the session is gone. */
export async function loadSession() {
  let r;
  try { r = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' }); } catch { throw new ApiError('network', 0); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 423 || !d.csrf) { location.href = '/'; throw new ApiError('auth', r.status); }
  csrf = d.csrf; session = d; return d;
}
export const getSession = () => session;

async function request(method, path, { body, signal, accept, retried } = {}) {
  if (!csrf) await loadSession();
  const headers = { 'X-CSRF': csrf, Accept: accept || 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let r;
  try { r = await fetch(path, { method, credentials: 'same-origin', cache: 'no-store', signal, headers, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { if (e && e.name === 'AbortError') throw e; throw new ApiError('network', 0); }
  if (r.status === 401 || r.status === 423) { location.href = '/'; throw new ApiError('auth', r.status); }
  if (r.status === 404 || r.status === 405 || r.status === 501) {
    const d = await r.clone().json().catch(() => ({}));
    if (r.status !== 404 || !d.error || d.error === 'not_found') throw new NotConnectedError(r.status);
    throw new ApiError(d.error, 404, d.message);
  }
  if (r.status === 403 && !retried) { // CSRF token may have rotated: refresh once and retry
    const d = await r.clone().json().catch(() => ({}));
    if (d.error === 'bad_csrf') { await loadSession(); return request(method, path, { body, signal, accept, retried: true }); }
  }
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new ApiError(d.error || 'http_' + r.status, r.status, d.message); }
  return r;
}
const json = async (r) => r.json().catch(() => { throw new ApiError('bad_response', r.status, 'The server sent an unreadable response.'); });

/* ---------- connection probe ---------- */
let probeCache = null; // { at, result }
/** Asks the backend for settings once; result is cached for 60 s unless force is set. Never assumes "connected". */
export async function probe(force = false) {
  if (!force && probeCache && Date.now() - probeCache.at < 60000) return probeCache.result;
  let result;
  try { const settings = await getSettings(); result = { status: 'connected', settings }; }
  catch (e) { result = e instanceof NotConnectedError ? { status: 'disconnected' } : { status: 'error', message: e.message }; }
  probeCache = { at: Date.now(), result }; return result;
}
export const markDisconnected = () => { probeCache = { at: Date.now(), result: { status: 'disconnected' } }; };

/* ---------- settings / usage ---------- */
export async function getSettings() { return normalizeSettings(await json(await request('GET', ENDPOINTS.settings))); }
/** The server stores no settings and answers 409 "settings_not_persisted" (an ApiError); the caller then applies them to the open tab only. */
/** @param {Partial<import('./contracts.js').PrivateAISettings>} patch */
export async function updateSettings(patch) { const r = await request('PUT', ENDPOINTS.settings, { body: patch }); return normalizeSettings(await json(r)); }
/** Expected: { today: { requests, tokens } | null, quota: { requests, tokens } | null, status, history: [{ day, requests, tokens }] }. Nulls mean "unavailable". */
export async function getUsage() { return json(await request('GET', ENDPOINTS.usage)); }

/* ---------- conversations ---------- */
/** Expected: [{ id, title, updatedAt, messageCount }] */
export async function listChats({ q = '' } = {}) {
  const r = await request('GET', ENDPOINTS.chats + (q ? '?q=' + encodeURIComponent(q) : '')); const d = await json(r);
  return Array.isArray(d) ? d : Array.isArray(d.chats) ? d.chats : [];
}
/** Expected: { id, title, updatedAt, messages: [{ id, role: 'user'|'assistant', content, createdAt }] } */
export async function getChat(id) { return json(await request('GET', ENDPOINTS.chat1(id))); }
export async function deleteChat(id) { await request('DELETE', ENDPOINTS.chat1(id)); return true; }

/* ---------- chat (streaming-ready) ---------- */
/**
 * Sends a message. `messages` is the recent conversation ([{ role, content }], ending with the message being answered): the server
 * stores nothing, so every request carries the context the model needs. `settings` carries the owner's rules and generation settings.
 * Works with either response type:
 *  - application/json: { conversationId, title?, userMessageId?, message: { id, content } }
 *  - text/event-stream: lines "data: {json}" with { type: 'meta'|'delta'|'done'|'error', ... }; Workers AI's raw { response: "..." } chunks
 *    and the final "[DONE]" are accepted as well.
 * onEvent receives { type: 'meta', conversationId, userMessageId, messageId, title } and { type: 'delta', text }.
 */
export async function sendMessage({ conversationId = null, message, messages = null, personalityId, settings = null, regenerate = false, editMessageId = null, signal, onEvent = () => {} }) {
  const body = { conversationId, message, personalityId, regenerate, editMessageId };
  if (messages) body.messages = messages;
  if (settings) body.settings = settings;
  const r = await request('POST', ENDPOINTS.chat, { body, signal, accept: 'text/event-stream, application/json' });
  const ct = r.headers.get('Content-Type') || '';
  if (!ct.includes('text/event-stream') || !r.body) {
    const d = await json(r); const m = d.message || {};
    onEvent({ type: 'meta', conversationId: d.conversationId, userMessageId: d.userMessageId, messageId: m.id, title: d.title });
    if (m.content) onEvent({ type: 'delta', text: String(m.content) });
    return { conversationId: d.conversationId, messageId: m.id, content: String(m.content || ''), title: d.title };
  }
  const out = { conversationId, messageId: null, content: '', title: undefined };
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  const handle = (data) => {
    if (data === '[DONE]') return;
    let ev; try { ev = JSON.parse(data); } catch { return; }
    if (ev.type === 'error') throw new ApiError(ev.code || 'stream_error', 0, ev.message || 'The response stopped with an error.');
    if (ev.type === 'meta') { Object.assign(out, { conversationId: ev.conversationId ?? out.conversationId, messageId: ev.messageId ?? out.messageId, title: ev.title ?? out.title }); onEvent({ type: 'meta', ...ev }); return; }
    const text = ev.type === 'delta' ? ev.text : typeof ev.response === 'string' ? ev.response : null;
    if (text) { out.content += text; onEvent({ type: 'delta', text }); }
    if (ev.type === 'done' && ev.messageId) out.messageId = ev.messageId;
  };
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
      if (data) handle(data);
    }
  }
  if (buf.trim().startsWith('data:')) handle(buf.trim().slice(5).trimStart());
  return out;
}
