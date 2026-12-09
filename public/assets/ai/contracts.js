/**
 * PRIVATE AI — shared contracts (frontend only).
 *
 * These shapes describe what the Worker (Cloudflare Workers AI, no database) accepts and returns.
 * Nothing here is sample data: there are no example conversations, messages or usage numbers. Only defaults for settings.
 * See docs/PRIVATE_AI_FRONTEND.md for the full API contract and docs/PRIVATE_AI_QWEN.md for the Qwen backend.
 */

/** API routes. The frontend never calls any other AI endpoint and never holds an API key. */
export const ENDPOINTS = Object.freeze({
  chat: '/api/private-ai/chat',            // POST   send / regenerate / edit (text/event-stream, or JSON)
  chats: '/api/private-ai/chats',          // GET    list conversations (always empty: nothing is stored)
  chat1: (id) => `/api/private-ai/chats/${encodeURIComponent(id)}`, // GET one, DELETE one (conversations are not stored)
  settings: '/api/private-ai/settings',    // GET / PUT
  usage: '/api/private-ai/usage',          // GET
});

/** Default model. The server decides the real model (AI_MODEL); "Connected" is never claimed here, it comes only from a real API response. */
export const MODEL_INFO = Object.freeze({
  name: 'Qwen 3.8 27B',
  id: '@cf/qwen/qwen3.8-27b',
  provider: 'Cloudflare Workers AI',
  vendor: 'Qwen (Alibaba)',
  contextWindow: 262144,
  description: 'General-purpose instruction-tuned model with reasoning and vision support, hosted on Cloudflare Workers AI. It runs through a server-side binding, so no API key ever reaches the browser. Private AI uses text chat only.',
});

/** What the browser sends as conversation context with each request (the server keeps nothing between requests, and applies its own limits too). */
export const CONTEXT = Object.freeze({ maxMessages: 40, maxChars: 80000 });

/** Global rule layers, highest priority first. Personalities can never disable layers 1 and 2. */
export const RULE_PRIORITY = Object.freeze([
  { id: 'global', name: 'Global instructions', desc: 'Your permanent instructions. Applied to every conversation and every personality.', locked: true },
  { id: 'religious', name: 'Personal religious rules', desc: 'Your own religious framework. Always active, in every personality, including Atheist / Secular.', locked: true },
  { id: 'personality', name: 'Active personality', desc: 'Tone and perspective of the selected personality. Works inside the two layers above.', locked: false },
  { id: 'conversation', name: 'Conversation', desc: 'What you ask in the current chat.', locked: false },
]);

export const PERSONALITIES = Object.freeze([
  {
    id: 'uncensored', name: 'Uncensored', tag: 'Adults 18+',
    summary: 'Frank, non-judgemental conversation about adult topics.',
    points: ['Open discussion of adult sexuality', 'Adult relationships', 'Sexual health and education', 'Consensual adult fantasies', 'Philosophical discussions'],
    note: 'All sexual conversations must concern consenting adults aged 18 or older.',
  },
  {
    id: 'secular', name: 'Atheist / Secular', tag: 'Evidence-based',
    summary: 'Secular reasoning and non-religious perspectives.',
    points: ['Secular philosophical reasoning', 'Non-religious perspectives', 'Critical examination of religious ideas', 'Evidence-based discussion'],
    note: 'May discuss religion critically, while your global rules stay respected.',
  },
  {
    id: 'religious', name: 'My Religious Rules', tag: 'Your framework',
    summary: 'Answers through the religious framework you configured.',
    points: ['Follows your configured personal religious framework', 'Discusses religious questions', 'Distinguishes your personal rules from established religious rulings'],
    note: 'Your rules are treated as your personal framework, not as a universal ruling.',
  },
  {
    id: 'custom', name: 'Custom', tag: 'Defined by you',
    summary: 'Your own personality: name, instructions and tone.',
    points: ['User-defined personality name', 'Custom instructions', 'Custom conversational tone'],
    note: 'Custom instructions sit below your global and religious rules.',
  },
]);

export const LIMITS = Object.freeze({ message: 16000, rules: 8000, customName: 40, customInstructions: 4000, customTone: 120, tempMin: 0, tempMax: 1.5, tokMin: 128, tokMax: 8192 });

/**
 * Default settings. The server stores nothing, so edits apply to the open tab only and start from these values again after a reload.
 * @typedef {{
 *   personalityId: 'uncensored'|'secular'|'religious'|'custom',
 *   customPersonality: { name: string, instructions: string, tone: string },
 *   globalRules: { instructions: string, religiousRules: string, enabled: true },
 *   model: { id: string, temperature: number, maxTokens: number },
 *   privacy: { historyEnabled: boolean, encryptedStorage: boolean },
 * }} PrivateAISettings
 */
export const DEFAULT_SETTINGS = Object.freeze({
  personalityId: 'religious',
  customPersonality: { name: '', instructions: '', tone: '' },
  globalRules: { instructions: '', religiousRules: '', enabled: true },
  model: { id: MODEL_INFO.id, temperature: 0.7, maxTokens: 2048 },
  privacy: { historyEnabled: false, encryptedStorage: false },
});

export const cloneDefaults = () => JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

/** Normalises a settings object from the server; unknown keys are dropped, missing ones fall back to the defaults. */
export function normalizeSettings(s) {
  const d = cloneDefaults(); if (!s || typeof s !== 'object') return d;
  const str = (v, max, f) => (typeof v === 'string' ? v.slice(0, max) : f);
  const num = (v, lo, hi, f) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : f);
  if (PERSONALITIES.some((p) => p.id === s.personalityId)) d.personalityId = s.personalityId;
  const c = s.customPersonality || {};
  d.customPersonality = { name: str(c.name, LIMITS.customName, ''), instructions: str(c.instructions, LIMITS.customInstructions, ''), tone: str(c.tone, LIMITS.customTone, '') };
  const g = s.globalRules || {};
  d.globalRules = { instructions: str(g.instructions, LIMITS.rules, ''), religiousRules: str(g.religiousRules, LIMITS.rules, ''), enabled: true }; // always on
  const m = s.model || {};
  d.model = { id: str(m.id, 120, d.model.id), temperature: num(m.temperature, LIMITS.tempMin, LIMITS.tempMax, d.model.temperature), maxTokens: Math.round(num(m.maxTokens, LIMITS.tokMin, LIMITS.tokMax, d.model.maxTokens)) };
  const p = s.privacy || {};
  d.privacy = { historyEnabled: typeof p.historyEnabled === 'boolean' ? p.historyEnabled : d.privacy.historyEnabled, encryptedStorage: typeof p.encryptedStorage === 'boolean' ? p.encryptedStorage : d.privacy.encryptedStorage };
  return d;
}
