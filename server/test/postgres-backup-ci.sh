#!/usr/bin/env bash
set -euo pipefail
backup=$(mktemp)
trap 'rm -f "$backup"' EXIT
docker exec "$PG_ID" pg_dump -U postgres --format=custom --dbname=whistle_mock > "$backup"
docker exec "$PG_ID" createdb -U postgres whistle_mock_restore
docker exec -i "$PG_ID" pg_restore -U postgres --exit-on-error -d whistle_mock_restore < "$backup"
# Compare full canonical mock state plus typed ledger; hashes only in output.
digest(){ docker exec "$PG_ID" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d "$1" -c "SELECT md5(whistle.lock_snapshot()::text || coalesce((SELECT jsonb_agg(to_jsonb(b) ORDER BY day,scope,subject)::text FROM whistle.push_budget b), '[]'));"; }
test "$(digest whistle_mock)" = "$(digest whistle_mock_restore)"
docker exec "$PG_ID" psql -X -v ON_ERROR_STOP=1 -U postgres -d whistle_mock_restore -c "DO \$\$ BEGIN IF has_table_privilege('whistle_runtime','whistle.events','SELECT') OR has_table_privilege('whistle_runtime','whistle.push_budget','SELECT') OR has_function_privilege('whistle_client','whistle.lock_snapshot()','EXECUTE') THEN RAISE EXCEPTION 'restore ACL leak'; END IF; END \$\$;"
