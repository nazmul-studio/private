# Card Vault — backend, encryption and security notes

## Architecture
- `src/cards.ts` (API) is mounted from `src/entry.ts`. entry.ts first asks the main Worker (`/api/auth/me`) to validate the session (idle/absolute expiry, lockdown, maintenance hold), then checks Origin and the `X-CSRF` token on every non-GET request.
- The server only ever stores ciphertext. Card number, expiry, optional CVV/CVC, notes, cardholder name, bank, nickname, last 4 and tags are inside AES-256-GCM blobs created in the browser.
- Plaintext server-side columns: card type id, group (derived server-side from the type), network, theme, favorite flag, archived time, timestamps.
- **CVV/CVC is optional** (banking card types only). It lives inside the encrypted `secret` blob (`{cardNumber, expiryMonth, expiryYear, cvv, notes}`), so it needs no column, no server change and is delivered only against a single-use reveal grant. The `preview` blob only holds a yes/no flag (`hasCvv`) so the UI can show a "CVV / CVC: Hidden" row. It is never searchable and never logged. Cards saved before this change simply have no `cvv` and keep working. Trade-off: a stored CVV next to the full number lets anyone who opens the vault use the card, so the Card Vault passphrase must stay strong and private.

## Encryption format (version `PVC1`)
`base64url( "PVC1" | IV(12 random bytes) | AES-GCM ciphertext+tag(16) )`
- **KEK**: PBKDF2-SHA-256, 600,000 iterations, random 16-byte salt stored in `card_vault_config` -> 256 bits -> HKDF-SHA-256 (salt `private-vault/card-vault/v1`, info `card-kek`) -> non-extractable AES-GCM key. File E2EE (`e2ee.js`) is untouched and uses a different salt and derivation, so the keys are independent (the UI also asks for a separate Card Vault passphrase).
- **DEK**: a new random 256-bit key for every save, wrapped with the KEK (`wrapped_dek`). Because the DEK changes on every encryption, a (key, IV) pair is never reused.
- **AAD** binds each blob to its role and card id: `PVC1|preview|<id>`, `PVC1|secret|<id>`, `PVC1|dek|<id>`, `PVC1|verify|0`. Moving a blob to another row or part fails authentication.
- `preview` (nickname, bank, holder, last4, label, tags, hasCvv) is delivered after unlock. `secret` (number, expiry, CVV, notes) is delivered only against a single-use reveal grant.

## Authorization model
1. **Unlock** (`POST /api/cards/stepup`, purpose `unlock`): secret code or device passkey. Creates a server-side unlock bound to this session for 10 minutes. The Card Vault passphrase is checked locally and never sent.
2. **Grants** (purposes `reveal`, `modify`, `delete`): random 256-bit token (only its SHA-256 is stored), bound to session + card + purpose, 60 s, consumed atomically in one SQL `UPDATE ... RETURNING`. Replays fail.
3. **Failures**: one atomic counter. 5 fails -> 15 min cooldown, 10 fails -> locked until recovery. Per-IP rate limits use the existing `SecurityState` Durable Object (240 req/10 min, 12 verifications/10 min, 5 recovery calls/hour).
4. Passkey step-up uses its own challenge table (`card_challenges`), `userVerification: required`, bound to the session. The existing `webauthn_challenges` table and its CHECK constraint are untouched.
5. **Honest limit**: with end-to-end encryption the server cannot stop a client that already holds the key from decrypting data it already has. The server gate controls when ciphertext is delivered (online guessing, stolen session, audit trail); the passphrase is what protects the data.

## Endpoints (all need a valid session; non-GET also need Origin + `X-CSRF`)
| Method & path | Needs | Purpose |
|---|---|---|
| GET `/api/cards/status` | session | setup/unlock/lock state, KDF public params, failed attempts, recovery state |
| POST `/api/cards/setup` | secret code | one-time: salt + verifier blob |
| POST `/api/cards/passkey/options` | session | WebAuthn options for step-up |
| POST `/api/cards/stepup` | secret or passkey | purposes unlock/reveal/modify/delete |
| POST `/api/cards/lock` | session | drop unlock + grants |
| GET `/api/cards` | unlock | list (never includes `secret_blob`) |
| POST `/api/cards` | unlock | create (client-generated UUIDv4, ciphertext) |
| PATCH `/api/cards/:id` | unlock | favorite / archive / restore |
| POST `/api/cards/:id/reveal` | unlock + reveal grant | returns `secret_blob` |
| PUT `/api/cards/:id` | unlock + modify grant | replace ciphertext |
| DELETE `/api/cards/:id` | unlock + delete grant | hard delete |
| GET `/api/cards/audit` | session | card events + account security events |
| POST `/api/cards/recovery/{start,cancel,complete}` | secret code (+ passkey on complete) | 48 h recovery |

## Recovery (48 h)
Server clock only (`ready_at = requested_at + 48 h`). Start needs the secret code and emails the security address. Complete (only inside the 7-day window after the wait) needs the secret code again, the passkey if any is registered, and explicit confirmation. It clears the lock, revokes **all** sessions and optionally wipes cards + encryption config. Time alone never authenticates. It cannot recover the Card Vault passphrase: that would need key escrow, which would break end-to-end encryption.

## Audit
`card_audit` is append-only (SQLite triggers abort UPDATE/DELETE). It stores event name, time, card id, short session tag, keyed IP hash and a short code, never card data. A failed audit write fails the request. The reveal audit row is written before ciphertext is returned.

## Deployment
1. Take a D1 Time Travel bookmark.
2. Apply `migrations/0009_card_vault.sql` (additive, `IF NOT EXISTS`). Earlier migrations of this database were not applied through `wrangler d1 migrations` (no `d1_migrations` table), so run the file directly: `wrangler d1 execute private --remote --file migrations/0009_card_vault.sql`.
3. Merge the PR / deploy the Worker. No new secrets or bindings are required.
4. Rollback: redeploy the previous Worker version; optionally `wrangler d1 time-travel restore private --bookmark <id>`. The new tables are inert without the new code.

## Known limitations
- D1 Time Travel keeps deleted rows (ciphertext only) for up to 30 days, so "secure delete" is a hard delete, not instant physical erasure.
- Account password/secret hashing uses PBKDF2 at 100,000 iterations (Workers runtime limit). The Card Vault key uses 600,000 iterations in the browser.
- Browsers cannot distinguish Face ID from fingerprint or device PIN, so the UI says "device passkey". Native iOS Face ID / Android BiometricPrompt need a native app (not part of this web project).
- Registering any passkey also makes a passkey mandatory at sign-in (existing behaviour of the main login).
- JavaScript cannot guarantee wiping decrypted strings from memory; the key is non-extractable and dropped on lock/reload.
- Rate limits are per-IP; the failed-attempt counter is global to the single owner.
- The "search card types" box in the Add Card wizard is not wired yet.
