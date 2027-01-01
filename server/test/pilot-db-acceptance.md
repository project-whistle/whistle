# Dedicated synthetic PostgreSQL 17 pilot acceptance
Only run in a new empty isolated pilot, never a production database. No actual user data or external providers. SQL Editor uses administrator connections, not an application login.

## Transaction-only role test (PostgreSQL 16+)
```sql
BEGIN;
GRANT whistle_runtime TO postgres WITH SET TRUE;
GRANT whistle_client TO postgres WITH SET TRUE;
SET LOCAL ROLE whistle_runtime;
DO $$ BEGIN
 IF current_user <> 'whistle_runtime' OR whistle.lock_snapshot() IS DISTINCT FROM '{}'::jsonb THEN RAISE EXCEPTION 'unexpected role or state'; END IF;
 IF whistle.reserve_push_attempt(999999,'synthetic-role',1,1) IS DISTINCT FROM true OR whistle.reserve_push_attempt(999999,'synthetic-role',1,1) IS DISTINCT FROM false THEN RAISE EXCEPTION 'budget mismatch'; END IF;
 BEGIN PERFORM 1 FROM whistle.events; RAISE EXCEPTION 'direct read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN INSERT INTO whistle.events DEFAULT VALUES; RAISE EXCEPTION 'direct insert allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET LOCAL ROLE whistle_client;
DO $$ BEGIN
 IF current_user <> 'whistle_client' THEN RAISE EXCEPTION 'unexpected role'; END IF;
 BEGIN PERFORM whistle.lock_snapshot(); RAISE EXCEPTION 'private RPC allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM whistle.events; RAISE EXCEPTION 'direct read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
SELECT count(*) AS remaining_budget FROM whistle.push_budget;
SELECT count(*) AS residual_set_grants FROM pg_auth_members WHERE member=('postgres'::regrole)::oid AND roleid IN (('whistle_runtime'::regrole)::oid,('whistle_client'::regrole)::oid) AND set_option;
```
Expected: both counts zero on the isolated pilot baseline. If baseline differs, stop rather than modifying memberships. This proves actual role behavior, not independent login. Never persist elevated admin SET grants.

## Two sessions
1. Session A: BEGIN; SELECT pg_backend_pid(), whistle.lock_snapshot(); SELECT pg_sleep(12); ROLLBACK;
2. While A sleeps, session B: BEGIN; SELECT pg_backend_pid(); attempt SELECT 1 FROM whistle.state_meta WHERE singleton FOR UPDATE NOWAIT; expect SQLSTATE 55P03; ROLLBACK. Distinct PIDs required.
3. Confirm no budget rows on synthetic day 999998. In A: BEGIN; SELECT pg_backend_pid(),whistle.reserve_push_attempt(999998,'synthetic-c1-a',1,1); SELECT pg_sleep(12); COMMIT;
4. While A sleeps, B: SELECT pg_backend_pid(),whistle.reserve_push_attempt(999998,'synthetic-c1-b',1,1); expect wait then false. Verify exactly two rows (global/all and owner/synthetic-c1-a) with attempts=1; no second owner.
5. Only if rows match the exact expected synthetic fixture, delete those two rows from whistle.push_budget by day, scope and subject. Verify zero residual rows. Do not delete data on any unexpected result.

## Independent login gate
Managed pilot still requires a separately provisioned dedicated restricted login with NOINHERIT, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOREPLICATION, NOBYPASSRLS, bounded connections and explicit role membership SET TRUE; never use postgres admin credentials in application or Git. Verify real driver session identity and role switch, TLS, no direct table access, concurrent independent sessions, and restore in an isolated target before enabling any cloud route. PostgreSQL 16 disposable CI validates the independent login and restore separately; it is not managed cloud driver proof.
