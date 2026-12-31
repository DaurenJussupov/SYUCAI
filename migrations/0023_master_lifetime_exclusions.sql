-- Only an explicitly confirmed, retired service/test registration can be
-- excluded through the administrator API. Retain the prior slot and account
-- in a private audit record, without deleting account or profile history.
CREATE TABLE master_lifetime_exclusions (
 account_id TEXT PRIMARY KEY,
 old_position INTEGER NOT NULL CHECK(old_position BETWEEN 1 AND 100),
 excluded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TRIGGER master_lifetime_excluded AFTER INSERT ON master_lifetime_exclusions BEGIN
 DELETE FROM master_lifetime_grants WHERE account_id=NEW.account_id AND position=NEW.old_position;
 -- If the campaign was full, award this newly available slot to the earliest
 -- previously unawarded distinct real registration instead of a later signup.
 INSERT OR IGNORE INTO master_lifetime_grants(position,account_id,registered_at)
 SELECT NEW.old_position,g.account_id,g.created_at
 FROM account_registrations g
 WHERE g.registration_type='master' AND g.email<>'' AND g.email NOT LIKE 'registration:%'
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_grants f JOIN account_registrations a ON a.account_id=f.account_id AND a.registration_type='master' WHERE a.email=g.email COLLATE NOCASE)
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_exclusions x JOIN account_registrations a ON a.account_id=x.account_id AND a.registration_type='master' WHERE a.email=g.email COLLATE NOCASE)
 ORDER BY g.created_at,g.account_id LIMIT 1;
END;
DROP TRIGGER master_lifetime_insert;
DROP TRIGGER master_lifetime_email;
CREATE TRIGGER master_lifetime_insert AFTER INSERT ON account_registrations
WHEN NEW.registration_type='master' AND NEW.email<>'' AND NEW.email NOT LIKE 'registration:%'
BEGIN
 INSERT OR IGNORE INTO master_lifetime_grants(position,account_id,registered_at)
 SELECT (WITH RECURSIVE slots(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM slots WHERE n<100) SELECT MIN(n) FROM slots WHERE NOT EXISTS(SELECT 1 FROM master_lifetime_grants f WHERE f.position=n)),NEW.account_id,NEW.created_at
 WHERE (SELECT COUNT(*) FROM master_lifetime_grants)<100
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_grants f JOIN account_registrations g ON g.account_id=f.account_id AND g.registration_type='master' WHERE g.email=NEW.email COLLATE NOCASE)
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_exclusions x JOIN account_registrations g ON g.account_id=x.account_id AND g.registration_type='master' WHERE g.email=NEW.email COLLATE NOCASE);
END;
CREATE TRIGGER master_lifetime_email AFTER UPDATE OF email ON account_registrations
WHEN NEW.registration_type='master' AND NEW.email<>'' AND NEW.email NOT LIKE 'registration:%'
BEGIN
 INSERT OR IGNORE INTO master_lifetime_grants(position,account_id,registered_at)
 SELECT (WITH RECURSIVE slots(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM slots WHERE n<100) SELECT MIN(n) FROM slots WHERE NOT EXISTS(SELECT 1 FROM master_lifetime_grants f WHERE f.position=n)),NEW.account_id,NEW.created_at
 WHERE (SELECT COUNT(*) FROM master_lifetime_grants)<100
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_grants f JOIN account_registrations g ON g.account_id=f.account_id AND g.registration_type='master' WHERE g.email=NEW.email COLLATE NOCASE)
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_exclusions x JOIN account_registrations g ON g.account_id=x.account_id AND g.registration_type='master' WHERE g.email=NEW.email COLLATE NOCASE);
END;
