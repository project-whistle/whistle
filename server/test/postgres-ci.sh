#!/usr/bin/env bash
set -euo pipefail
# Dedicated ephemeral CI database; never point at production.
pg(){ docker exec -i "$PG_ID" psql -X -v ON_ERROR_STOP=1 -U postgres -d whistle_mock "$@"; }
for i in 1 2; do for f in sql/*.sql; do pg < "$f"; done; done
pg <<'SQL'
SELECT count(*)=2 AS schema_versions FROM whistle.schema_version;
SET ROLE whistle_runtime;
SELECT whistle.lock_snapshot();
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('whistle_runtime','whistle.entities','SELECT') OR has_function_privilege('whistle_client','whistle.lock_snapshot()','EXECUTE') THEN RAISE EXCEPTION 'ACL leak'; END IF;
END $$;
SQL
# First session owns the global lock, second waits and must see the committed state.
pg <<'SQL' &
BEGIN;
SET LOCAL ROLE whistle_runtime;
SELECT whistle.lock_snapshot();
SELECT whistle.apply_changes('[{"kind":"events","key":"a","doc":{"owner":"synthetic","status":"active"}}]');
SELECT pg_sleep(2);
COMMIT;
SQL
pid=$!
sleep 0.4
pg -At <<'SQL' > /tmp/whistle-ci-snapshot
BEGIN;
SET LOCAL ROLE whistle_runtime;
SELECT whistle.lock_snapshot()->'events'->'a'->>'status';
COMMIT;
SQL
wait "$pid"
grep -qx active /tmp/whistle-ci-snapshot
if pg -c "INSERT INTO whistle.entities VALUES ('events','b','{\"owner\":\"synthetic\",\"status\":\"active\"}')"; then echo 'uniqueness failed'; exit 1; fi
