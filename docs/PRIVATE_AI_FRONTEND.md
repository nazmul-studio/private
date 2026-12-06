# Private AI — frontend module and API contract

Frontend only. The backend (Cloudflare Worker + Workers AI + D1) is built separately; until it exists the module shows a real "not connected" state.

## Files
- `public/assets/ai/private-ai.js` — controller, mounted from `app.js` like Card Vault (`initPrivateAI(#view-ai)`)
- `public/assets/ai/api.js` — the only file that calls `/api/private-ai/*`
- `public/assets/ai/contracts.js` — endpoints, model info, personalities, default settings, `normalizeSettings()`
- `public/assets/ai/markdown.js` — dependency-free, escape-first Markdown renderer (CSP allows no CDN)
- `public/assets/ai/views/*.js` — page templates
- `public/assets/ai.css` — styles, all scoped to `#view-ai`
- Edits to existing files: one sidebar button + `#view-ai` container in `public/app.html`, one import + one router branch in `public/assets/app.js`. Nothing in `src/`, `migrations/`, auth or other modules changed.

Routes: `#ai`, `#ai/chat`, `#ai/chat/<id>`, `#ai/chat/new`, `#ai/conversations`, `#ai/personalities`, `#ai/rules`, `#ai/model`, `#ai/privacy`, `#ai/usage`.

## Honesty rules
- No sample conversations, replies or usage numbers anywhere.
- "Connected" only after `GET /api/private-ai/settings` answers 2xx.
- Settings start from defaults (`DEFAULT_SETTINGS`); Save calls the real API. Nothing is stored in the browser except the light/dark preference.

## Auth
Use the existing session. Mount the routes in `src/entry.ts` behind `gate()` exactly like `/api/cards/*` (session check, and Origin + `X-CSRF` on non-GET). The frontend sends `X-CSRF` on every request and retries once after a `403 {"error":"bad_csrf"}`.

## How the frontend detects "not connected"
- `404` with body `{"error":"not_found"}` (the Vault's generic fallback), `405` or `501` → not connected.
- A real missing conversation must therefore return `404 {"error":"chat_not_found"}`, never the generic code.
- `401`/`423` → redirect to sign-in. Other errors show `message` from the JSON body if present.

## Endpoints

### `POST /api/private-ai/chat`
Request:
```json
{ "conversationId": "string|null", "message": "string", "personalityId": "uncensored|secular|religious|custom", "regenerate": false, "editMessageId": "string|null" }
```
- `conversationId: null` → create a conversation.
- `regenerate: true` → replace the last assistant reply for the last user message.
- `editMessageId` → the user edited that message; drop it and everything after, then answer the new text.

Response, either:
- JSON: `{ "conversationId", "title"?, "userMessageId"?, "message": { "id", "content" } }`
- `text/event-stream` (preferred), one JSON object per `data:` line:
  - `{ "type": "meta", "conversationId", "userMessageId"?, "messageId"?, "title"? }` (send first)
  - `{ "type": "delta", "text": "..." }` (repeat)
  - `{ "type": "done", "messageId"?, "usage"? }`
  - `{ "type": "error", "code"?, "message" }`
  - Raw Workers AI chunks `{ "response": "..." }` and `data: [DONE]` are also accepted.

**System prompt must be built on the server**, in this order, for every request and every personality: 1) global instructions, 2) personal religious rules, 3) personality instructions (custom name/tone/instructions for `custom`), 4) conversation. Never trust a system prompt from the client. Sexual content only between consenting adults (18+).

Model: `@cf/zai-org/glm-4.7-flash` via the existing `AI` binding, e.g. `env.AI.run(model, { messages, stream: true, temperature, max_tokens })`. Clamp `temperature` (0–1.5) and `max_tokens` (128–8192) server-side.

### `GET /api/private-ai/chats?q=`
`[{ "id", "title", "updatedAt": epochMs, "messageCount"? }]` newest first (or `{ "chats": [...] }`).

### `GET /api/private-ai/chats/:id`
`{ "id", "title", "updatedAt", "messages": [{ "id", "role": "user|assistant", "content", "createdAt" }] }`

### `DELETE /api/private-ai/chats/:id`
2xx on success. ("Clear history" deletes each conversation with this endpoint.)

### `GET /api/private-ai/settings` / `PUT /api/private-ai/settings`
GET returns the full object; PUT receives a partial object (only the saved section) and returns the full, updated object.
```json
{
  "personalityId": "religious",
  "customPersonality": { "name": "", "instructions": "", "tone": "" },
  "globalRules": { "instructions": "", "religiousRules": "", "enabled": true },
  "model": { "id": "@cf/zai-org/glm-4.7-flash", "temperature": 0.7, "maxTokens": 2048 },
  "privacy": { "historyEnabled": true, "encryptedStorage": true }
}
```
`globalRules.enabled` is always `true`; the server should ignore attempts to change it.

### `GET /api/private-ai/usage`
`{ "today": { "requests", "tokens" }, "quota": { "requests", "tokens" } | null, "status"?: "string", "history": [{ "day": "YYYY-MM-DD", "requests", "tokens" }] }`
