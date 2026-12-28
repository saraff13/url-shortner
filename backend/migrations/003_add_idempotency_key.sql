ALTER TABLE urls
ADD COLUMN idempotency_key  VARCHAR(128) UNIQUE,
ADD COLUMN idempotency_hash CHAR(64);
