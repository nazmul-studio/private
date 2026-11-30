-- Card Vault (additive only: nothing existing is altered). All card content is ciphertext produced in the browser.
CREATE TABLE IF NOT EXISTS card_vault_config (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL, verify TEXT NOT NULL, iter INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, type_id TEXT NOT NULL, category_id TEXT NOT NULL, network TEXT NOT NULL, theme TEXT NOT NULL, is_favorite INTEGER NOT NULL DEFAULT 0, archived_at INTEGER, preview_blob TEXT NOT NULL, secret_blob TEXT NOT NULL, wrapped_dek TEXT NOT NULL, fmt INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_cards_created ON cards(created_at);
CREATE TABLE IF NOT EXISTS card_grants (id_hash TEXT PRIMARY KEY, session_hash TEXT NOT NULL, purpose TEXT NOT NULL CHECK (purpose IN ('unlock','reveal','modify','delete')), card_id TEXT, uses_left INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_card_grants_exp ON card_grants(expires_at);
CREATE TABLE IF NOT EXISTS card_challenges (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, session_hash TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS card_state (id INTEGER PRIMARY KEY CHECK (id = 1), fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0, locked INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO card_state(id) VALUES (1);
CREATE TABLE IF NOT EXISTS card_recovery (id TEXT PRIMARY KEY, status TEXT NOT NULL CHECK (status IN ('waiting','cancelled','done')), requested_at INTEGER NOT NULL, ready_at INTEGER NOT NULL, finished_at INTEGER, ip_hash TEXT);
CREATE TABLE IF NOT EXISTS card_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, event TEXT NOT NULL, card_id TEXT, session TEXT, ip_hash TEXT, detail TEXT);
CREATE INDEX IF NOT EXISTS idx_card_audit_at ON card_audit(at);
CREATE TRIGGER IF NOT EXISTS card_audit_no_update BEFORE UPDATE ON card_audit BEGIN SELECT RAISE(ABORT, 'card_audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS card_audit_no_delete BEFORE DELETE ON card_audit BEGIN SELECT RAISE(ABORT, 'card_audit is append-only'); END;
