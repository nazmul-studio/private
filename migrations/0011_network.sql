-- Network Control: home ISP billing + router MAC blocking (Xiaomi 4C on OpenWrt pulls the blocked list; the Worker never reaches the router).
CREATE TABLE IF NOT EXISTS net_customers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, package TEXT, fee INTEGER NOT NULL DEFAULT 0, paid_through TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, manual_block INTEGER NOT NULL DEFAULT 0, note TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS net_devices (mac TEXT PRIMARY KEY, customer_id INTEGER NOT NULL, label TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_net_devices_customer ON net_devices(customer_id);
-- Payments are an append-only ledger. The customer name is copied so history survives deleting a customer.
CREATE TABLE IF NOT EXISTS net_payments (id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, customer_name TEXT NOT NULL, months INTEGER NOT NULL, amount INTEGER NOT NULL, from_month TEXT NOT NULL, to_month TEXT NOT NULL, note TEXT, at INTEGER NOT NULL, session TEXT);
CREATE INDEX IF NOT EXISTS idx_net_payments_customer ON net_payments(customer_id, at);
CREATE TRIGGER IF NOT EXISTS net_payments_no_update BEFORE UPDATE ON net_payments BEGIN SELECT RAISE(ABORT, 'net_payments is append-only'); END;
CREATE TRIGGER IF NOT EXISTS net_payments_no_delete BEFORE DELETE ON net_payments BEGIN SELECT RAISE(ABORT, 'net_payments is append-only'); END;
-- Devices the router saw in its DHCP leases (so MACs can be picked instead of typed).
CREATE TABLE IF NOT EXISTS net_seen (mac TEXT PRIMARY KEY, ip TEXT, host TEXT, last_seen INTEGER NOT NULL);
-- One router key. Only its SHA-256 is stored; the key itself is shown once when generated.
CREATE TABLE IF NOT EXISTS net_router (id INTEGER PRIMARY KEY CHECK (id = 1), token_hash TEXT NOT NULL, token_hint TEXT NOT NULL, created_at INTEGER NOT NULL, last_sync INTEGER, last_count INTEGER);
CREATE TABLE IF NOT EXISTS net_settings (id INTEGER PRIMARY KEY CHECK (id = 1), due_day INTEGER NOT NULL DEFAULT 10, title TEXT NOT NULL, message TEXT NOT NULL, pay_info TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL);
INSERT OR IGNORE INTO net_settings (id, due_day, title, message, pay_info, updated_at) VALUES (1, 10, 'আপনার প্যাকেজের মেয়াদ শেষ', 'ইন্টারনেট আবার চালু করতে মাসিক বিল পরিশোধ করুন। বিল পরিশোধের কয়েক মিনিটের মধ্যে সংযোগ চালু হয়ে যাবে।', '', 0);
CREATE TABLE IF NOT EXISTS net_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, action TEXT NOT NULL, target TEXT, session TEXT, ip_hash TEXT);
CREATE INDEX IF NOT EXISTS idx_net_audit_at ON net_audit(at);
CREATE TRIGGER IF NOT EXISTS net_audit_no_update BEFORE UPDATE ON net_audit BEGIN SELECT RAISE(ABORT, 'net_audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS net_audit_no_delete BEFORE DELETE ON net_audit BEGIN SELECT RAISE(ABORT, 'net_audit is append-only'); END;
-- Settings for the new-user page (unknown devices) and the block_unknown switch.
CREATE TABLE IF NOT EXISTS net_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
