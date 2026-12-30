BEGIN;
-- Database-enforced uniqueness for high-risk records independent of caller.
CREATE UNIQUE INDEX IF NOT EXISTS unique_response ON whistle.entities((doc->>'event'),(doc->>'actor')) WHERE kind='responses';
CREATE UNIQUE INDEX IF NOT EXISTS unique_recipient ON whistle.entities((doc->>'event'),(doc->>'actor')) WHERE kind='recipients';
CREATE UNIQUE INDEX IF NOT EXISTS unique_media_part ON whistle.entities((doc->>'session'),(doc->>'seq')) WHERE kind='parts';
CREATE UNIQUE INDEX IF NOT EXISTS unique_push_device ON whistle.entities((doc->>'fingerprint')) WHERE kind='devices' AND doc->>'revoked'='false';
CREATE UNIQUE INDEX IF NOT EXISTS unique_outbox_device ON whistle.entities((doc->>'event'),(doc->>'device')) WHERE kind='outbox';
INSERT INTO whistle.schema_version VALUES(2) ON CONFLICT DO NOTHING;
COMMIT;
