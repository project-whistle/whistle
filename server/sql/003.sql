BEGIN;
-- A typed ledger, distinct from the mock JSON state: daily attempts are
-- reserved atomically, even across separate DB connections and restarts.
CREATE TABLE IF NOT EXISTS whistle.push_budget (
  day bigint NOT NULL CHECK(day>=0),
  scope text NOT NULL CHECK(scope IN ('global','owner')),
  subject text NOT NULL CHECK(length(subject) BETWEEN 1 AND 64),
  attempts integer NOT NULL CHECK(attempts>0),
  PRIMARY KEY(day,scope,subject),
  CHECK((scope='global' AND subject='all') OR (scope='owner' AND subject<>'all'))
);
ALTER TABLE whistle.push_budget ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON whistle.push_budget FROM PUBLIC,whistle_runtime,whistle_client;
CREATE OR REPLACE FUNCTION whistle.reserve_push_attempt(p_day bigint,p_owner text,p_global integer,p_owner_limit integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,whistle AS $$
DECLARE n integer; m integer;
BEGIN
  IF p_day<0 OR p_owner IS NULL OR length(p_owner)>64 OR p_owner='all'
     OR p_global NOT BETWEEN 0 AND 1000000 OR p_owner_limit NOT BETWEEN 0 AND 1000000
  THEN RAISE EXCEPTION 'invalid budget'; END IF;
  -- Same transaction lock used by mock state. No externally visible partial debit.
  PERFORM 1 FROM whistle.state_meta WHERE singleton=true FOR UPDATE;
  SELECT attempts INTO n FROM whistle.push_budget WHERE day=p_day AND scope='global' AND subject='all';
  SELECT attempts INTO m FROM whistle.push_budget WHERE day=p_day AND scope='owner' AND subject=p_owner;
  IF coalesce(n,0)>=p_global OR coalesce(m,0)>=p_owner_limit THEN RETURN false; END IF;
  INSERT INTO whistle.push_budget VALUES(p_day,'global','all',1)
    ON CONFLICT(day,scope,subject) DO UPDATE SET attempts=push_budget.attempts+1;
  INSERT INTO whistle.push_budget VALUES(p_day,'owner',p_owner,1)
    ON CONFLICT(day,scope,subject) DO UPDATE SET attempts=push_budget.attempts+1;
  RETURN true;
END $$;
CREATE OR REPLACE FUNCTION whistle.prune_push_budget(p_day bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,whistle AS $$
BEGIN
  PERFORM 1 FROM whistle.state_meta WHERE singleton=true FOR UPDATE;
  DELETE FROM whistle.push_budget WHERE day<p_day-7;
END $$;
REVOKE ALL ON FUNCTION whistle.reserve_push_attempt(bigint,text,integer,integer),whistle.prune_push_budget(bigint) FROM PUBLIC,whistle_client;
GRANT EXECUTE ON FUNCTION whistle.reserve_push_attempt(bigint,text,integer,integer),whistle.prune_push_budget(bigint) TO whistle_runtime;
INSERT INTO whistle.schema_version VALUES(3) ON CONFLICT DO NOTHING;
COMMIT;
