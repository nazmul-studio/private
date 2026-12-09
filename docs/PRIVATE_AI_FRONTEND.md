# Private AI — frontend module and API contract

The frontend talks to a stateless Worker backend (`src/qwenchat.js`, Qwen on Cloudflare Workers AI). See `docs/PRIVATE_AI_QWEN.md` for the backend, configuration and testing. If the backend is not deployed, the module shows a real "not connected" state.

## Files
- `public/assets/ai/private-ai.js` — controller, mounted from `app.js` like Card Vault (`initPrivateAI(#view-ai)`)
- `public/assets/ai/api.js` — the only file that calls `/api/private-ai/*`
- `public/assets/ai/contracts.js` — endpoints, model info, personalities, default settings, `normalizeSettings()`
- `public/assets/ai/markdown.js` — dependency-free, escape-first Markdown renderer (CSP allows no CDN)
- `public/assets/ai/views/*.js` — page templates
- `public/assets/ai.css` — styles, all scoped to `#view-ai`

Routes: `#ai`, `#ai/chat`, `#ai/chat/new`, `#ai/conversations`, `#ai/personalities`, `#ai/rules`, `#ai/model`, `#ai/privacy`, `#ai/usage`.

## Honesty rules
- No sample conversations, replies or usage numbers anywhere.
- "Connected" only after `GET /api/private-ai/settings` answers 2xx.
- Nothing is stored on the server or in the browser (except the light/dark preference). A conversation lives in the open tab only. Settings edited in the UI apply to that tab and are sent with every message; after a reload they start from the defaults again.

## Auth
The routes are mounted in `src/entry.ts` behind `gate()` exactly like `/api/cards/*` (session check, and Origin + `X-CSRF` on non-GET). The frontend sends `X-CSRF` on every request and retries once after a `403 {"error":"bad_csrf"}`.

## How the frontend detects "not connected"
- `404` with body `{"error":"not_found"}` (the Vault's generic fallback), `405` or `501` → not connected.
- A real missing conversation must therefore return `404 {"error":"chat_not_found"}`, never the generic code.
- `401`/`423` → redirect to sign-in. Other errors show `message` from the JSON body if present.

## Endpoints

### `POST /api/private-ai/chat`
Request:
```json
{
  "messages": [{ "role": "user|assistant", "content": "string" }],
  "personalityId": "uncensored|secular|religious|custom",
  "settings": {
    "globalRules": { "instructions": "", "religiousRules": "" },
    "customPersonality": { "name": "", "instructions": "", "tone": "" },
    "model": { "temperature": 0.7, "maxTokens": 2048 }
  }
}
```
- `messages` is the recent conversation and must end with the user's message. The browser sends at most the newest 40 turns / 80,000 characters; the server applies its own limits and sends the model only what fits.
- `conversationId`, `message`, `regenerate` and `editMessageId` are still sent for compatibility but nothing is stored, so the server ignores them (regenerate and edit simply send the already-trimmed `messages`). A single `message` string is accepted if `messages` is absent.
- Any `system` (or other non user/assistant) role is rejected with `400 invalid_role`. The browser can never choose the model.

Response: `text/event-stream`, one JSON object per `data:` line:
  - `{ "type": "meta" }` (first)
  - `{ "type": "delta", "text": "..." }` (repeat)
  - `{ "type": "done" }`
  - `{ "type": "error", "code", "message" }`

The system prompt is built only on the server, in this order: core rules, global instructions, personal religious rules, personality (custom name/tone/instructions for `custom`). Sexual content only between consenting adults (18+).

### `GET /api/private-ai/settings` / `PUT /api/private-ai/settings`
GET returns the server's defaults (`persisted: false`), including the model id the server uses. PUT answers `409 {"error":"settings_not_persisted"}`; the page then applies the change to the open tab only.
```json
{
  "personalityId": "religious",
  "customPersonality": { "name": "", "instructions": "", "tone": "" },
  "globalRules": { "instructions": "", "religiousRules": "", "enabled": true },
  "model": { "id": "@cf/qwen/qwen3.8-27b", "temperature": 0.7, "maxTokens": 2048 },
  "privacy": { "historyEnabled": false, "encryptedStorage": false },
  "persisted": false
}
```

### `GET /api/private-ai/chats`, `GET|DELETE /api/private-ai/chats/:id`
Conversations are not stored: the list is always `[]` and a single conversation answers `404 {"error":"chat_not_found"}`.

### `GET /api/private-ai/usage`
No usage is counted: `{ "today": null, "quota": null, "status": "unavailable", "history": [] }`. The pages show "Unavailable".
