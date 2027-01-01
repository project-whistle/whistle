-- Run ONLY in an empty, dedicated synthetic database as migration administrator.
-- Do not run against production. All fixture changes are rolled back.
BEGIN;
DO $$ DECLARE a boolean;b boolean;c boolean; BEGIN
 IF whistle.lock_snapshot() IS DISTINCT FROM '{}'::jsonb OR EXISTS(SELECT 1 FROM whistle.push_budget) THEN RAISE EXCEPTION 'not empty'; END IF;
 a:=whistle.reserve_push_attempt(999999,'synthetic-c1-a',2,1);
 b:=whistle.reserve_push_attempt(999999,'synthetic-c1-a',2,1);
 c:=whistle.reserve_push_attempt(999999,'synthetic-c1-b',2,1);
 IF a IS DISTINCT FROM true OR b IS DISTINCT FROM false OR c IS DISTINCT FROM true OR whistle.reserve_push_attempt(999999,'synthetic-c1-c',2,1) IS DISTINCT FROM false THEN RAISE EXCEPTION 'budget mismatch'; END IF;
 INSERT INTO whistle.events(id,owner,level,mode,friend_radius,status,started,revision) VALUES('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','need_help','A',1,'active',1,1);
 BEGIN INSERT INTO whistle.events(id,owner,level,mode,friend_radius,status,started,revision) VALUES('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','need_help','A',1,'active',1,1); RAISE EXCEPTION 'duplicate accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN INSERT INTO whistle.live_locations VALUES('10000000-0000-4000-8000-000000000003',0,0,0,1,now()); RAISE EXCEPTION 'orphan accepted'; EXCEPTION WHEN foreign_key_violation THEN NULL; END;
 BEGIN INSERT INTO whistle.live_locations VALUES('10000000-0000-4000-8000-000000000001',0,91,0,1,now()); RAISE EXCEPTION 'bad coordinate accepted'; EXCEPTION WHEN check_violation THEN NULL; END;
END $$;
ROLLBACK;
SELECT 'PASS' AS result, (SELECT count(*) FROM whistle.events) AS remaining_events,(SELECT count(*) FROM whistle.push_budget) AS remaining_budget;
