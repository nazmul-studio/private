# Private AI backend

Backend for the Private AI module (frontend: `docs/PRIVATE_AI_FRONTEND.md`, merged in PR #4). It runs inside the existing Worker, behind the Vault's own authentication. Nothing in the frontend was changed.

## Architecture

```
browser ──► src/entry.ts ──► gate()  (session, lockdown/hold, Origin + X-CSRF on non-GET)
                              └──► src/privateai.js  handlePrivateAI()
                                     ├─ src/aipolicy.js   pure logic: validation, system prompt, SSE/model-stream parsing, error mapping
                                     ├─ src/aicrypto.js   AES-256-GCM helpers (optional encryption at rest)
                                     ├─ D1 (DB)           private_ai_* tables
                                     ├─ SECURITY DO       rate limits (same Durable Object Card Vault uses)
                                     └─ env.AI.run()      Workers AI, @cf/zai-org/glm-4.7-flash, streaming
```

- `src/entry.ts` mounts `/api/private-ai` and `/api/private-ai/*` behind `gate()` exactly like `/api/cards/*` and `/api/dns/*`. A failed gate returns its response and the handler never runs. The hourly cron also prunes old usage counters.
- The handler repeats the Origin check for non-GET requests (defence in depth). CSRF and the session are checked only by `gate()`.
- Logic that does not need Cloudflare lives in plain `.js` modules so it can be tested with `node --test`, like `cardpolicy.js`.
- Every reply is a stream. The model call happens first; if it fails, the browser gets a normal JSON error. Once it succeeds, the Worker answers with `text/event-stream` and finishes saving in `ctx.waitUntil`, so a closed tab cannot leave half-written data.

## API

All endpoints need a signed-in session. Non-GET requests need `Origin` = the Vault's origin and the `X-CSRF` header (the frontend already sends both). Errors are `{ "error": code, "message": text }`. A missing conversation is `404 chat_not_found` (never the generic `not_found`, which the frontend reads as "not connected").

| Method and path | Purpose |
|---|---|
| `POST /api/private-ai/chat` | Send, regenerate or edit. Streams (SSE). |
| `GET /api/private-ai/chats?q=&limit=&offset=` | List, newest first. `q` matches titles only. Default and maximum `limit` is 200. Returns a plain array. |
| `GET /api/private-ai/chats/:id` | One conversation with its messages. |
| `DELETE /api/private-ai/chats/:id` | Delete the conversation and its messages. |
| `GET /api/private-ai/settings` | Full settings. |
| `PUT /api/private-ai/settings` | Partial update, returns the full object. |
| `GET /api/private-ai/usage` | Real counters, last 30 days. |

### Chat request

```json
{ "conversationId": "uuid|null", "message": "text", "personalityId": "uncensored|secular|religious|custom", "regenerate": false, "editMessageId": "uuid|null" }
```

- Any other field (`system`, `messages`, `model`, `temperature`...) is ignored. The model, temperature and token limit always come from the saved settings.
- `regenerate`: answers the last stored user message again and replaces the replies after it. The `message` field is ignored.
- `editMessageId`: must be a user message of this conversation. It and everything after it are replaced by `message` and a new reply.
- `personalityId` is validated against the supported list (`400 invalid_personality`). If it is missing, the saved personality is used.
- Limits: message 16,000 characters, request body 64 KB, 400 messages per conversation, 1,000 conversations.

### SSE protocol

One JSON object per `data:` line, events separated by a blank line (what `public/assets/ai/api.js` parses).

```
data: {"type":"meta","conversationId":"…"?,"userMessageId":"…","messageId":"…"}
data: {"type":"delta","text":"…"}                      (repeats)
data: {"type":"meta","conversationId":"…","title":"…"} (new conversations only, after the data is saved)
data: {"type":"done","messageId":"…","usage":{"inputTokens":n,"outputTokens":n}?}
data: {"type":"error","code":"…","message":"…"}       (instead of done)
```

Why two `meta` events: nothing is written to D1 until the reply finished cleanly, so a new conversation's id is announced only after it exists. The frontend accepts several `meta` events. `usage` appears only when the model reported token counts.

Error codes: `rate_limited`, `daily_limit`, `quota_exhausted`, `model_busy`, `model_rate_limited`, `model_not_permitted`, `model_timeout`, `model_error`, `empty_response`, `save_failed`, plus validation errors (`empty_message`, `message_too_long`, `invalid_message`, `invalid_personality`, `invalid_edit`, `message_not_found`, `nothing_to_regenerate`, `conversation_full`, `limit`, `history_disabled`, `too_large`, `invalid_json`).

### What is and is not saved

A user message and its reply are written together, in one D1 batch, only after the reply finished cleanly. If the model fails, returns nothing, the stream is cut, the browser disconnects or the save fails, **nothing** is stored (including the user's message) and an earlier reply that was being regenerated stays as it was. A reply you stop in the browser stays visible there until you reload, but the server does not keep it.

### Settings

```json
{ "personalityId": "", "customPersonality": { "name": "", "instructions": "", "tone": "" },
  "globalRules": { "instructions": "", "religiousRules": "", "enabled": true },
  "model": { "id": "@cf/zai-org/glm-4.7-flash", "temperature": 0.7, "maxTokens": 2048 },
  "privacy": { "historyEnabled": true, "encryptedStorage": true },
  "status": { "encryption": "…", "endToEnd": false } }
```

- `globalRules.enabled` is always `true`; any other value is ignored.
- `model.id` must be on the server allowlist (`MODELS` in `src/aipolicy.js`), else `400 model_not_allowed`. `temperature` is clamped to 0–1.5 and `maxTokens` to 128–8192.
- `privacy.encryptedStorage` in the response is what is actually happening: `true` only when the user wants encryption **and** `PRIVATE_AI_KEY` is configured.
- `status` is extra information; the frontend ignores unknown keys.

### Usage

`{ today: { requests, tokens, inputTokens, outputTokens, unreportedRequests }, quota, status, history: [{ day, requests, tokens }] }`

- Counted by this vault, per UTC day. `tokens` adds only token counts the model reported; `unreportedRequests` says how many requests did not report any. Nothing is estimated.
- A request is counted once the model started answering (also when it then failed or was cut). Requests refused before that are not counted.
- `quota` is `null` unless you set `PRIVATE_AI_DAILY_REQUESTS` and/or `PRIVATE_AI_DAILY_TOKENS`. These are limits you choose; the vault enforces them (`429 daily_limit`). Cloudflare's own allowance cannot be read from a Worker.
- Counters older than 90 days are deleted by the hourly cron. With history off, usage still counts numbers (never content).

## D1 schema (`migrations/0011_private_ai.sql`)

| Table | Columns |
|---|---|
| `private_ai_conversations` | `id` PK, `owner_id`, `title`, `title_enc`, `personality_id`, `message_count`, `created_at`, `updated_at` · index `(owner_id, updated_at DESC)` |
| `private_ai_messages` | `id` PK, `conversation_id`, `owner_id`, `seq`, `role` (`user`/`assistant`), `content`, `enc`, `created_at` · `UNIQUE(conversation_id, seq)` · index `(owner_id, conversation_id, seq)` |
| `private_ai_settings` | `owner_id` PK, `data`, `enc`, `updated_at` |
| `private_ai_usage` | `(owner_id, day)` PK, `requests`, `input_tokens`, `output_tokens`, `reported_requests` |

Every query is parameterized and filtered by `owner_id`. The Vault has a single owner, so the code uses the constant `owner`; the column exists so isolation is enforced and tested at the SQL level. Timestamps are epoch milliseconds. IP addresses and message content are never written to the usage table.

## Authentication and authorization

1. `gate()` (unchanged) validates the session cookie, idle/absolute expiry, lockdown and maintenance hold, and for non-GET requests the Origin and the CSRF token.
2. The handler re-checks Origin on non-GET requests, rate limits by hashed IP (240 requests / 10 min for the API, 30 chat messages / 10 min), and scopes every SQL statement by owner.
3. Conversation ids must be UUIDs; anything else is `404 chat_not_found`. A conversation you do not own is indistinguishable from one that does not exist, and the model is never called for it.
4. Responses are `Cache-Control: no-store`. Error responses never include the raw upstream error, a stack or message content. Logs contain only short error codes (`private_ai_model_error model_busy`), never content.

No CSP or session code was changed. There is no API key in the frontend: the model is reached through the Worker's `AI` binding.

## System prompt hierarchy

Built only in `buildSystemPrompt()` on the server, as one system message, for every request:

1. **Application safety and security rules** (`APP_RULES`): adults only; no sexual content involving anyone under 18 or any character described as under 18; sexual content only between consenting adults, nothing non-consensual, coerced or exploitative; no help with real-world abuse or harm; taboo subjects (such as incest) may be discussed as fiction, history, psychology, ethics, law or religion without assuming real-world intent; keep fiction, real events, medical information and religion separate; no shaming or moralizing toward an adult asking about consensual adult topics; the owner's personal religious rules are never presented as universal doctrine.
2. **Owner's global rules**: always included.
3. **Owner's religious rules**: always included, in every personality including Atheist / Secular.
4. **Personality**: `uncensored`, `secular`, `religious` or `custom` (name, tone, instructions). Placed below layers 1 to 3 and cannot switch them off.
5. **Conversation**: the stored history (newest messages that fit 48,000 characters) and the new message.

Layer 1 states that it wins over layers 2 to 4. This is an instruction to the model, not a technical guarantee: the model can still make mistakes, and the vault does not run a separate content filter on replies.

## Model

| | |
|---|---|
| Model | `@cf/zai-org/glm-4.7-flash` (Z.ai GLM-4.7-Flash, 131,072-token context, reasoning model) |
| Verified | 8 December 2026 in Cloudflare's model page and changelog: available on Workers AI, streaming supported (`stream: true` returns SSE), and still available on the Workers Free plan after the 28 July 2026 change that moved other models to Workers Paid |
| Price | $0.0605 per million input tokens, $0.40 per million output tokens (billed as Neurons) |
| Allowlist | only this model, in `MODELS` (`src/aipolicy.js`). Add an ID there only after checking its availability, streaming and output format. |

The reply text is read from the OpenAI-style `choices[0].delta.content`. Reasoning text (`reasoning_content`) is never forwarded or stored. If a reply contains no visible text (for example all tokens went to reasoning) it is reported as `empty_response`, not saved. The request asks for `stream_options.include_usage` to get token counts and is retried without it if the runtime rejects it.

Failure handling: a model idle for 60 s is `model_timeout`; Cloudflare codes map to safe errors (`3036` allowance used up → `429 quota_exhausted`, `3040` capacity → `503 model_busy`, `3021` rate limit → `429`, `5035` plan → `502 model_not_permitted`); anything else is `502 model_error`.

## Privacy and encryption: what is true

- **History**: when `historyEnabled` is `false`, no conversation or message content is written anywhere. Each message is then answered on its own (the model sees only the current message, because earlier turns are not stored), and regenerate and edit are refused with `409 history_disabled`. Existing conversations stay until you delete them.
- **Encryption at rest (server-side)**: with the `PRIVATE_AI_KEY` secret set and `encryptedStorage` on, titles, messages and settings are stored as AES-256-GCM ciphertext (random IV per value; the owner, record and field are bound as authenticated data, so a blob cannot be moved to another record). The key is a Worker secret. The Worker must decrypt to talk to the model and the browser, so **anyone who controls the Worker or the secret can read the data. This is not end-to-end encryption**, unlike the Card Vault. The text also reaches Workers AI to be answered.
- **Without the key**, data is stored as plain text in D1, and settings report `encryptedStorage: false` and `status.encryption: "unavailable…"`. Rows already encrypted cannot be read without the key (`503 encryption_key_missing`); a wrong key never returns text.
- Not encrypted: conversation ids, timestamps, personality ids, message counts, roles and usage counters. Search covers titles only (messages are not searchable).
- Deleted data may remain in D1 Time Travel backups for Cloudflare's retention period.
- No third-party analytics. Message content is never logged.
- Titles are the first line of your first message (cut to 60 characters), not generated by the model, so they cost no Neurons.

## Deployment

1. Create a 32-byte key and store it as a secret (optional, enables encryption at rest):
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` then `npx wrangler secret put PRIVATE_AI_KEY`.
   Keep a copy somewhere safe: without it, encrypted conversations are unreadable. Do not change it while encrypted data exists.
2. Optional limits: `PRIVATE_AI_DAILY_REQUESTS`, `PRIVATE_AI_DAILY_TOKENS` (vars or secrets).
3. Apply the migration: `npm run migrate:local` to try it, `npm run migrate` for production. This was **not** run for this change.
4. Deploy (`npm run deploy`). The `AI` binding already exists in `wrangler.jsonc`.
5. Open Private AI → the status pill turns to connected only when `GET /api/private-ai/settings` answers.

## Free-tier limits

The Workers AI figures were checked against Cloudflare's pricing page and changelog on 8 December 2026. The D1 and Workers figures are from general knowledge and were not re-checked: confirm them on Cloudflare's pricing pages before relying on them.

- Workers AI: 10,000 Neurons per day on Workers Free and Paid, reset at 00:00 UTC; past that, Workers Free requests fail (`429`, code `3036`) and Workers Paid is billed $0.011 per 1,000 Neurons. Roughly a few hundred short replies a day, fewer for long chats, since every request resends history (up to 48,000 characters). The allowance is not unlimited.
- D1 free: 5 GB, 5 million rows read and 100,000 rows written per day. Each chat turn writes about 4 rows and reads the whole conversation (up to 400 messages).
- Workers Free: 100,000 requests per day and 10 ms CPU per request; streaming mostly waits on I/O, but long replies with encryption on a Free plan may approach the CPU limit.

## Known limitations

- Single owner. Multi-user support would need real per-user ids from the auth system.
- With history off, no multi-turn memory (see above). A future optional `history` field in the request would fix this without storing anything.
- Search covers titles only. Titles are not model-generated.
- A reply you stop is not kept server-side.
- The model's behavior follows the prompt but is not guaranteed; there is no separate output filter.
- Per-conversation caps (400 messages) and context trimming (48,000 characters) are fixed constants in `src/aipolicy.js`.
- Tests use `node:sqlite` as a stand-in for D1 and fake Workers AI streams. They do not exercise real D1, the real Durable Object, `gate()` itself or the real model. Needs Node 22.13+ (`node:sqlite` without a flag).
