-- Router Monitor (src/monitor.ts). The same CREATE statements also run on first use, so the section works before this migration is applied.
-- The write audit of the removed DNS section is deleted here for good.
DROP TRIGGER IF EXISTS dns_audit_no_update;
DROP TRIGGER IF EXISTS dns_audit_no_delete;
DROP TABLE IF EXISTS dns_audit;

-- One row per router report: data = JSON array of [time, mac, ip, host, protocol, rule, hits, app?]. Kept MONITOR_RETENTION_DAYS days.
CREATE TABLE IF NOT EXISTS monitor_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, data TEXT NOT NULL);
-- One row per Bangladesh day: totals for the overview, data used per device, VPN attempts. first_id = first monitor_logs row of that day.
CREATE TABLE IF NOT EXISTS monitor_days (day INTEGER PRIMARY KEY, first_id INTEGER, entries INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, batch TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS monitor_rules (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, target TEXT NOT NULL, scope_kind TEXT NOT NULL, scope_id TEXT, time_from TEXT, time_to TEXT, enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
-- Names typed in the Router Monitor. Network Control customers and bills are never changed from here.
CREATE TABLE IF NOT EXISTS monitor_names (mac TEXT PRIMARY KEY, name TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS monitor_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS monitor_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
CREATE TRIGGER IF NOT EXISTS monitor_audit_no_update BEFORE UPDATE ON monitor_audit BEGIN SELECT RAISE(ABORT, 'monitor_audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS monitor_audit_no_delete BEFORE DELETE ON monitor_audit BEGIN SELECT RAISE(ABORT, 'monitor_audit is append-only'); END;
