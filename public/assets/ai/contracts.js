/**
 * PRIVATE AI — shared contracts (frontend only).
 *
 * These shapes describe what the future backend (Cloudflare Worker + Workers AI + D1) is expected to accept and return.
 * Nothing here is sample data: there are no example conversations, messages or usage numbers. Only defaults for settings.
 * See docs/PRIVATE_AI_FRONTEND.md for the full API contract.
 */

/** API routes. The frontend never calls any other AI endpoint and never holds an API key. */
export const ENDPOINTS = Object.freeze({
  chat: '/api/private-ai/chat',            // POST   send / regenerate / edit (JSON or text/event-stream)
  chats: '/api/private-ai/chats',          // GET    list conversations (?q= search)
  chat1: (id) => `/api/private-ai/chats/${encodeURIComponent(id)}`, // GET one, DELETE one
  settings: '/api/private-ai/settings',    // GET / PUT
  usage: '/api/private-ai/usage',          // GET
});

/** Preferred model. "Connected" is never claimed here; connection state comes only from a real API response. */
export const MODEL_INFO = Object.freeze({
  name: 'GLM-4.7-Flash',
  id: '@cf/zai-org/glm-4.7-flash',
  provider: 'Cloudflare Workers AI',
  vendor: 'Z.ai',
  contextWindow: 131072,
  description: 'Fast multilingual text-generation model tuned for dialogue, instruction following and multi-turn reasoning. Runs on Cloudflare Workers AI through a server-side binding, so no API key ever reaches the browser.',
});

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
 * Default settings (nothing is saved until the backend exists).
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
  privacy: { historyEnabled: true, encryptedStorage: true },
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
