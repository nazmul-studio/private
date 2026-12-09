# Private AI — Qwen backend

Private AI answers with **Qwen 3.8 27B** (`@cf/qwen/qwen3.8-27b`) on Cloudflare Workers AI, through the Worker's existing `AI` binding. There is no separate Qwen site or app.
Model page: https://developers.cloudflare.com/workers-ai/models/qwen3.8-27b/

## What it is (and is not)
- `POST /api/private-ai/chat` streams the answer over server-sent events. The routes live in `src/qwenchat.js` (handler) and `src/qwenpolicy.js` (pure logic), mounted in `src/entry.ts` behind `gate()` (valid session, lockdown/hold check, Origin and CSRF on non-GET).
- **Stateless.** No chat, message, setting or usage number is written to D1, R2 or KV. No migration was added. There is no AI memory. The browser sends the recent conversation with each request; the Worker sends the model only what fits (newest 40 turns / 80,000 characters).
- **Not end-to-end encrypted.** The Worker and Cloudflare Workers AI process the prompt text to produce each reply. Message text is not logged.
- The system prompt is built only on the server. The browser cannot send a `system` role and cannot choose the model.
- Not part of this change: E2EE, encrypted storage in R2, the master passphrase, permanent deletion after failed attempts.

## Configuration (`wrangler.jsonc` vars, no new bindings)
| Variable | Default | Meaning |
| --- | --- | --- |
| `AI_MODEL` | `@cf/qwen/qwen3.8-27b` | Workers AI model id. Must look like `@cf/<vendor>/<model>`; anything else falls back to Qwen. |
| `AI_REASONING_EFFORT` | `low` | `low`, `medium` or `xhigh`. The model's own default is `xhigh`, which is slow and costs more output tokens. |

Reasoning tokens count as output tokens. If answers are cut short, raise *Maximum output tokens* on the Model Settings page (the server allows 128–8192) or lower the reasoning effort.

## Rate limits and size limits
30 chat requests per 10 minutes per IP (the existing `SECURITY` Durable Object), 512 KB per request, 16,000 characters per message.

## Errors
Workers AI failures are mapped to short messages (`model_busy` 503, `model_limit` 429, `model_timeout` 504, `model_unavailable` 502, `model_rejected` 502, `model_error` 502, `empty_response`). Provider error text is never forwarded. If Workers AI rejects the newer parameter names (`max_completion_tokens`, `reasoning_effort`), the Worker retries once with `max_tokens` only.

## Tests
`npm test` includes `tests/qwenpolicy.test.mjs` (validation, model id, prompt, context, stream parsing, error mapping) and `tests/qwenchat.test.mjs` (handler with a mocked `AI` binding: streaming, invalid input, Origin, rate limit, AI failures, retry, no storage, `entry.ts` wiring behind `gate()`). They use a mock; **they do not call the real model.**

## Checking the real model after deploy
1. Deploy this branch (Workers Builds preview or `npx wrangler deploy`). No migration is needed.
2. Sign in, open Private AI. The status pill should read *Connected* and Model Settings should show `@cf/qwen/qwen3.8-27b`.
3. Send "Say hello in Bangla and English." A streamed answer means Workers AI accepted the request.
4. Send a follow-up that depends on the first answer, to confirm the conversation context is used.
5. If the answer shows reasoning text, or is empty, or the request fails with `model_rejected`, check `wrangler tail` for `qwen_stream_failed` / `qwen_model_error` (only an error code is logged) and adjust `AI_REASONING_EFFORT`.
