-- New registrations only; do not notify for historical accounts or ordinary users.
CREATE TABLE master_registration_alerts (
 account_id TEXT PRIMARY KEY,
 registered_at TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','sent','needs_review')),
 first_attempt INTEGER,
 next_attempt INTEGER NOT NULL DEFAULT 0,
 claimed_at INTEGER,
 attempts INTEGER NOT NULL DEFAULT 0,
 payload TEXT,
 provider_id TEXT,
 sent_at TEXT
);
CREATE INDEX master_registration_alerts_due ON master_registration_alerts(status,next_attempt);
CREATE TRIGGER master_registration_alert_after_insert
AFTER INSERT ON account_registrations WHEN NEW.registration_type='master'
BEGIN
 INSERT OR IGNORE INTO master_registration_alerts(account_id,registered_at)
 VALUES(NEW.account_id,NEW.created_at);
END;
