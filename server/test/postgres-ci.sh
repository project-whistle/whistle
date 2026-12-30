#!/usr/bin/env bash
set -euo pipefail
# Dedicated ephemeral CI database; never point at production.
pg(){ docker exec -i "$PG_ID" psql -X -v ON_ERROR_STOP=1 -U postgres -d whistle_mock "$@"; }
for i in 1 2; do for f in sql/*.sql; do pg < "$f"; done; done
pg <<'SQL'
DO $$ BEGIN
 IF (SELECT count(*) FROM whistle.schema_version)<>4 THEN RAISE EXCEPTION 'migration count'; END IF;
END $$;
CREATE ROLE whistle_ci_login LOGIN NOINHERIT PASSWORD 'synthetic-ci-login-only';
GRANT whistle_runtime TO whistle_ci_login;
SET ROLE whistle_runtime;
SELECT whistle.lock_snapshot();
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('whistle_runtime','whistle.entities','SELECT') OR has_table_privilege('whistle_runtime','whistle.push_budget','SELECT') OR has_function_privilege('whistle_client','whistle.reserve_push_attempt(bigint,text,integer,integer)','EXECUTE') OR has_function_privilege('whistle_client','whistle.lock_snapshot()','EXECUTE') THEN RAISE EXCEPTION 'ACL leak'; END IF;
END $$;
SQL
# First session owns the global lock, second waits and must see the committed state.
pg <<'SQL' &
BEGIN;
SET LOCAL ROLE whistle_runtime;
SELECT whistle.lock_snapshot();
SELECT whistle.apply_changes('[{"kind":"events","key":"00000000-0000-4000-8000-000000000099","doc":{"id":"00000000-0000-4000-8000-000000000099","owner":"00000000-0000-4000-8000-000000000098","status":"active","level":"need_help","mode":"B","friendRadius":5,"started":1,"revision":1,"radius":5}}]');
SELECT pg_sleep(2);
COMMIT;
SQL
pid=$!
sleep 0.4
pg -At <<'SQL' > /tmp/whistle-ci-snapshot
BEGIN;
SET LOCAL ROLE whistle_runtime;
SELECT whistle.lock_snapshot()->'events'->'00000000-0000-4000-8000-000000000099'->>'status';
COMMIT;
SQL
wait "$pid"
grep -qx active /tmp/whistle-ci-snapshot
if pg -c "INSERT INTO whistle.events VALUES ('00000000-0000-4000-8000-000000000097','00000000-0000-4000-8000-000000000098','need_help','B',5,'active',1,NULL,1,5)"; then echo 'uniqueness failed'; exit 1; fi

# Clear the synthetic SQL lock-test row so API tests start with a clean fixture.
pg -c "DELETE FROM whistle.events WHERE id='00000000-0000-4000-8000-000000000099';"
