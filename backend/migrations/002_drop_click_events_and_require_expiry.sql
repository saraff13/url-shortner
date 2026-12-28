DROP TABLE IF EXISTS click_events;

UPDATE urls
SET expires_at = created_at + INTERVAL '7 days'
WHERE expires_at IS NULL;

ALTER TABLE urls
ALTER COLUMN expires_at SET NOT NULL;
