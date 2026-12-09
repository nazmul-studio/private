-- Private AI backend. New tables only; no earlier migration is touched.
-- Every row carries owner_id. The Vault has one owner, so the application uses the constant 'owner', but every read, update and
-- delete is still scoped by owner_id (defence in depth, and it makes cross-owner isolation testable).
-- Timestamps are Unix epoch milliseconds, like the rest of the schema.

CREATE TABLE IF NOT EXISTS private_ai_conversations (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL,
  title         TEXT NOT NULL,
  title_enc     INTEGER NOT NULL DEFAULT 0,      -- 1 = title is an AES-GCM blob (see docs/PRIVATE_AI_BACKEND.md)
  personality_id TEXT NOT NULL,
  message_count INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pai_conv_owner_updated ON private_ai_conversations(owner_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS private_ai_messages (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  owner_id        TEXT NOT NULL,
  seq             INTEGER NOT NULL,              -- position inside the conversation, starts at 1
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content         TEXT NOT NULL,
  enc             INTEGER NOT NULL DEFAULT 0,    -- 1 = content is an AES-GCM blob
  created_at      INTEGER NOT NULL,
  UNIQUE (conversation_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_pai_msg_conv ON private_ai_messages(owner_id, conversation_id, seq);

CREATE TABLE IF NOT EXISTS private_ai_settings (
  owner_id   TEXT PRIMARY KEY,
  data       TEXT NOT NULL,                      -- JSON, or an AES-GCM blob when enc = 1
  enc        INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- Counters only. No message content, no prompts. Tokens are added only when the model reports them.
CREATE TABLE IF NOT EXISTS private_ai_usage (
  owner_id          TEXT NOT NULL,
  day               TEXT NOT NULL,               -- UTC day, YYYY-MM-DD (Workers AI also resets at 00:00 UTC)
  requests          INTEGER NOT NULL DEFAULT 0,
  input_tokens      INTEGER NOT NULL DEFAULT 0,
  output_tokens     INTEGER NOT NULL DEFAULT 0,
  reported_requests INTEGER NOT NULL DEFAULT 0,  -- how many of `requests` carried a token count from the model
  PRIMARY KEY (owner_id, day)
);
