-- Reserve one permanent place per distinct master registration email. Existing
-- registrations (including archived and softly deleted ones) keep their original
-- order. The ledger stores only the original internal account ID and rank.
CREATE TABLE master_lifetime_grants (
 position INTEGER PRIMARY KEY CHECK(position BETWEEN 1 AND 100),
 account_id TEXT NOT NULL UNIQUE,
 registered_at TEXT NOT NULL
);
INSERT INTO master_lifetime_grants(position,account_id,registered_at)
WITH first_registrations AS (
 SELECT account_id,created_at,ROW_NUMBER() OVER (PARTITION BY LOWER(email) ORDER BY created_at,account_id) AS email_order
 FROM account_registrations
 WHERE registration_type='master' AND email<>'' AND email NOT LIKE 'registration:%'
), ranked AS (
 SELECT account_id,created_at,ROW_NUMBER() OVER (ORDER BY created_at,account_id) AS position
 FROM first_registrations WHERE email_order=1
)
SELECT position,account_id,created_at FROM ranked WHERE position<=100;

-- New accounts initially may have a blank or internal storage-key email; the
-- subsequent email update is the point at which the real email becomes known.
-- D1 serializes writes so these assignments cannot race beyond the 100 limit.
CREATE TRIGGER master_lifetime_insert AFTER INSERT ON account_registrations
WHEN NEW.registration_type='master' AND NEW.email<>'' AND NEW.email NOT LIKE 'registration:%'
BEGIN
 INSERT OR IGNORE INTO master_lifetime_grants(position,account_id,registered_at)
 SELECT COALESCE((SELECT MAX(position) FROM master_lifetime_grants),0)+1,NEW.account_id,NEW.created_at
 WHERE COALESCE((SELECT MAX(position) FROM master_lifetime_grants),0)<100
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_grants f JOIN account_registrations g ON g.account_id=f.account_id AND g.registration_type='master' WHERE g.email=NEW.email COLLATE NOCASE);
END;
CREATE TRIGGER master_lifetime_email AFTER UPDATE OF email ON account_registrations
WHEN NEW.registration_type='master' AND NEW.email<>'' AND NEW.email NOT LIKE 'registration:%'
BEGIN
 INSERT OR IGNORE INTO master_lifetime_grants(position,account_id,registered_at)
 SELECT COALESCE((SELECT MAX(position) FROM master_lifetime_grants),0)+1,NEW.account_id,NEW.created_at
 WHERE COALESCE((SELECT MAX(position) FROM master_lifetime_grants),0)<100
 AND NOT EXISTS(SELECT 1 FROM master_lifetime_grants f JOIN account_registrations g ON g.account_id=f.account_id AND g.registration_type='master' WHERE g.email=NEW.email COLLATE NOCASE);
END;
