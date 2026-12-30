-- Isolated synthetic pilot. No cloud credentials. Private tables and narrow service boundary.
BEGIN;
CREATE SCHEMA IF NOT EXISTS whistle;
REVOKE ALL ON SCHEMA whistle FROM PUBLIC;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='whistle_runtime') THEN CREATE ROLE whistle_runtime NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='whistle_client') THEN CREATE ROLE whistle_client NOLOGIN; END IF;
END $$;
CREATE TABLE IF NOT EXISTS whistle.schema_version (version integer PRIMARY KEY);
INSERT INTO whistle.schema_version VALUES (1) ON CONFLICT DO NOTHING;
-- Individual entity rows; server owns validation. One global transaction lock in isolated MVP.
CREATE TABLE IF NOT EXISTS whistle.state_meta (singleton boolean PRIMARY KEY CHECK(singleton), revision bigint NOT NULL DEFAULT 0);
INSERT INTO whistle.state_meta VALUES(true,0) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS whistle.entities (
  kind text NOT NULL CHECK (kind IN ('accounts','settings','credentials','devices','presence','invites','requests','friends','blocks','events','locations','recipients','responses','approaches','jobs','outbox','idem','media','parts','holds','grants','exports','checkins','audits','attempts')),
  key text NOT NULL CHECK(length(key) BETWEEN 1 AND 200),
  doc jsonb NOT NULL CHECK(jsonb_typeof(doc)='object'),
  PRIMARY KEY(kind,key)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_event ON whistle.entities((doc->>'owner')) WHERE kind='events' AND doc->>'status'='active';
CREATE INDEX IF NOT EXISTS event_entities ON whistle.entities(kind,(doc->>'event'));
CREATE INDEX IF NOT EXISTS presence_expiry ON whistle.entities((doc->>'expires')) WHERE kind='presence';
ALTER TABLE whistle.entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE whistle.state_meta ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA whistle FROM PUBLIC,whistle_runtime,whistle_client;
CREATE OR REPLACE FUNCTION whistle.lock_snapshot() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,whistle AS $$
DECLARE result jsonb;
BEGIN
  PERFORM 1 FROM whistle.state_meta WHERE singleton=true FOR UPDATE;
  SELECT coalesce(jsonb_object_agg(kind,rows),'{}'::jsonb) INTO result FROM
    (SELECT kind,jsonb_object_agg(key,doc) AS rows FROM whistle.entities GROUP BY kind) t;
  RETURN result;
END $$;
CREATE OR REPLACE FUNCTION whistle.apply_changes(changes jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,whistle AS $$
DECLARE x jsonb;
BEGIN
  IF jsonb_typeof(changes)!='array' OR jsonb_array_length(changes)>50000 THEN RAISE EXCEPTION 'invalid changes'; END IF;
  FOR x IN SELECT value FROM jsonb_array_elements(changes) LOOP
    IF x->'doc'='null'::jsonb THEN DELETE FROM whistle.entities WHERE kind=x->>'kind' AND key=x->>'key';
    ELSE INSERT INTO whistle.entities(kind,key,doc) VALUES(x->>'kind',x->>'key',x->'doc')
      ON CONFLICT(kind,key) DO UPDATE SET doc=excluded.doc; END IF;
  END LOOP;
  UPDATE whistle.state_meta SET revision=revision+1 WHERE singleton=true;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA whistle FROM PUBLIC,whistle_client;
GRANT USAGE ON SCHEMA whistle TO whistle_runtime;
GRANT EXECUTE ON FUNCTION whistle.lock_snapshot(),whistle.apply_changes(jsonb) TO whistle_runtime;
COMMIT;
