-- NextDNS write audit (append-only). Stores only which router and which action. Never domains, IPs, keys or profile ids.
CREATE TABLE IF NOT EXISTS dns_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, slot TEXT NOT NULL, action TEXT NOT NULL, ok INTEGER NOT NULL, ip_hash TEXT);
CREATE INDEX IF NOT EXISTS idx_dns_audit_at ON dns_audit(at);
CREATE TRIGGER IF NOT EXISTS dns_audit_no_update BEFORE UPDATE ON dns_audit BEGIN SELECT RAISE(ABORT, 'dns_audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS dns_audit_no_delete BEFORE DELETE ON dns_audit BEGIN SELECT RAISE(ABORT, 'dns_audit is append-only'); END;
