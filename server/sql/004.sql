BEGIN;
-- Canonical typed relations for urgent-event authorization. The legacy JSON
-- store remains for other kinds only. Epoch milliseconds deliberately match
-- the virtual clock; spatial match is mock math, not PostGIS.
CREATE TABLE IF NOT EXISTS whistle.events (
 id uuid PRIMARY KEY, owner uuid NOT NULL,
 level text NOT NULL CHECK(level IN ('need_help','help_now')),
 mode text NOT NULL CHECK(mode IN ('A','B','AB')),
 friend_radius double precision NOT NULL CHECK(friend_radius BETWEEN .5 AND 5),
 status text NOT NULL CHECK(status IN ('active','ended')),
 started bigint NOT NULL CHECK(started>=0),
 ended bigint,
 revision integer NOT NULL CHECK(revision>=1),
 radius double precision CHECK(radius BETWEEN .5 AND 5),
 CHECK((status='active' AND ended IS NULL) OR (status='ended' AND ended IS NOT NULL AND ended>=started))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_typed_active_event ON whistle.events(owner) WHERE status='active';
CREATE TABLE IF NOT EXISTS whistle.live_locations (
 event uuid PRIMARY KEY REFERENCES whistle.events(id) ON DELETE CASCADE,
 seq bigint NOT NULL CHECK(seq>=0),
 lat double precision NOT NULL CHECK(lat BETWEEN -90 AND 90),
 lng double precision NOT NULL CHECK(lng BETWEEN -180 AND 180),
 accuracy_m double precision NOT NULL CHECK(accuracy_m BETWEEN .001 AND 10000),
 captured_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS whistle.alert_recipients (
 event uuid NOT NULL REFERENCES whistle.events(id) ON DELETE CASCADE,
 actor uuid NOT NULL, route_a boolean NOT NULL, route_b boolean NOT NULL,
 revoked boolean NOT NULL DEFAULT false,
 PRIMARY KEY(event,actor),CHECK(route_a OR route_b)
);
CREATE TABLE IF NOT EXISTS whistle.responses (
 event uuid NOT NULL, actor uuid NOT NULL, route_b boolean NOT NULL,
 note text CHECK(char_length(note)<=20),
 PRIMARY KEY(event,actor),
 FOREIGN KEY(event,actor) REFERENCES whistle.alert_recipients(event,actor) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS recipient_actor_idx ON whistle.alert_recipients(actor,event);
ALTER TABLE whistle.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE whistle.live_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE whistle.alert_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE whistle.responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON whistle.events,whistle.live_locations,whistle.alert_recipients,whistle.responses FROM PUBLIC,whistle_runtime,whistle_client;

-- Migration is atomic, validates every old row, and can be rerun.
INSERT INTO whistle.events(id,owner,level,mode,friend_radius,status,started,ended,revision,radius)
 SELECT key::uuid,(doc->>'owner')::uuid,doc->>'level',doc->>'mode',(doc->>'friendRadius')::double precision,doc->>'status',(doc->>'started')::bigint,(doc->>'ended')::bigint,(doc->>'revision')::integer,(doc->>'radius')::double precision
 FROM whistle.entities WHERE kind='events' ON CONFLICT(id) DO NOTHING;
INSERT INTO whistle.live_locations(event,seq,lat,lng,accuracy_m,captured_at)
 SELECT key::uuid,(doc->>'seq')::bigint,(doc->'location'->>'lat')::double precision,(doc->'location'->>'lng')::double precision,(doc->'location'->>'accuracy_m')::double precision,(doc->'location'->>'captured_at')::timestamptz
 FROM whistle.entities WHERE kind='locations' ON CONFLICT(event) DO NOTHING;
INSERT INTO whistle.alert_recipients(event,actor,route_a,route_b,revoked)
 SELECT (doc->>'event')::uuid,(doc->>'actor')::uuid,(doc->>'A')::boolean,(doc->>'B')::boolean,coalesce((doc->>'revoked')::boolean,false)
 FROM whistle.entities WHERE kind='recipients' ON CONFLICT(event,actor) DO NOTHING;
INSERT INTO whistle.responses(event,actor,route_b,note)
 SELECT (doc->>'event')::uuid,(doc->>'actor')::uuid,(doc->>'B')::boolean,doc->>'note'
 FROM whistle.entities WHERE kind='responses' ON CONFLICT(event,actor) DO NOTHING;
DELETE FROM whistle.entities WHERE kind IN ('events','locations','recipients','responses');
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='no_legacy_event_rows' AND conrelid='whistle.entities'::regclass) THEN
 ALTER TABLE whistle.entities ADD CONSTRAINT no_legacy_event_rows CHECK(kind NOT IN ('events','locations','recipients','responses'));
 END IF;
END $$;

CREATE OR REPLACE FUNCTION whistle.lock_snapshot() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,whistle AS $$
DECLARE result jsonb;
BEGIN
 PERFORM 1 FROM whistle.state_meta WHERE singleton=true FOR UPDATE;
 SELECT coalesce(jsonb_object_agg(kind,rows),'{}'::jsonb) INTO result FROM
 (SELECT kind,jsonb_object_agg(key,doc) AS rows FROM (
  SELECT kind,key,doc FROM whistle.entities
  UNION ALL SELECT 'events',id::text,jsonb_build_object('id',id,'owner',owner,'level',level,'mode',mode,'friendRadius',friend_radius,'status',status,'started',started,'ended',ended,'revision',revision,'radius',radius) FROM whistle.events
  UNION ALL SELECT 'locations',event::text,jsonb_build_object('seq',seq,'location',jsonb_build_object('lat',lat,'lng',lng,'accuracy_m',accuracy_m,'captured_at',to_char(captured_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) FROM whistle.live_locations
  UNION ALL SELECT 'recipients',event::text||':'||actor::text,jsonb_build_object('event',event,'actor',actor,'A',route_a,'B',route_b,'revoked',revoked) FROM whistle.alert_recipients
  UNION ALL SELECT 'responses',event::text||':'||actor::text,jsonb_build_object('event',event,'actor',actor,'B',route_b,'note',note) FROM whistle.responses
 ) entries GROUP BY kind) grouped;
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION whistle.apply_changes(changes jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,whistle AS $$
DECLARE x jsonb; d jsonb; k text; ty text;
BEGIN
 IF jsonb_typeof(changes)!='array' OR jsonb_array_length(changes)>50000 THEN RAISE EXCEPTION 'invalid changes'; END IF;
 PERFORM 1 FROM whistle.state_meta WHERE singleton=true FOR UPDATE;
 FOR x IN SELECT value FROM jsonb_array_elements(changes) LOOP
   ty:=x->>'kind'; k:=x->>'key'; d:=x->'doc';
   IF ty='events' THEN
     IF d='null'::jsonb THEN DELETE FROM whistle.events WHERE id=k::uuid;
     ELSE
       IF d->>'id' IS DISTINCT FROM k THEN RAISE EXCEPTION 'event key mismatch'; END IF;
       IF EXISTS(SELECT 1 FROM whistle.events e WHERE e.id=k::uuid AND (e.owner IS DISTINCT FROM (d->>'owner')::uuid OR e.started IS DISTINCT FROM (d->>'started')::bigint OR e.revision>(d->>'revision')::integer OR e.status='ended' AND d->>'status'<>'ended')) THEN RAISE EXCEPTION 'event invariant'; END IF;
       INSERT INTO whistle.events VALUES(k::uuid,(d->>'owner')::uuid,d->>'level',d->>'mode',(d->>'friendRadius')::double precision,d->>'status',(d->>'started')::bigint,(d->>'ended')::bigint,(d->>'revision')::integer,(d->>'radius')::double precision)
       ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,level=excluded.level,mode=excluded.mode,friend_radius=excluded.friend_radius,status=excluded.status,started=excluded.started,ended=excluded.ended,revision=excluded.revision,radius=excluded.radius;
     END IF;
   ELSIF ty='locations' THEN
     IF d='null'::jsonb THEN DELETE FROM whistle.live_locations WHERE event=k::uuid;
     ELSE
       INSERT INTO whistle.live_locations VALUES(k::uuid,(d->>'seq')::bigint,(d->'location'->>'lat')::double precision,(d->'location'->>'lng')::double precision,(d->'location'->>'accuracy_m')::double precision,(d->'location'->>'captured_at')::timestamptz)
       ON CONFLICT(event) DO UPDATE SET seq=excluded.seq,lat=excluded.lat,lng=excluded.lng,accuracy_m=excluded.accuracy_m,captured_at=excluded.captured_at;
     END IF;
   ELSIF ty='recipients' THEN
     IF d='null'::jsonb THEN DELETE FROM whistle.alert_recipients WHERE event=split_part(k,':',1)::uuid AND actor=split_part(k,':',2)::uuid;
     ELSE
       IF k IS DISTINCT FROM (d->>'event')||':'||(d->>'actor') THEN RAISE EXCEPTION 'recipient key mismatch'; END IF;
       INSERT INTO whistle.alert_recipients VALUES((d->>'event')::uuid,(d->>'actor')::uuid,(d->>'A')::boolean,(d->>'B')::boolean,coalesce((d->>'revoked')::boolean,false))
       ON CONFLICT(event,actor) DO UPDATE SET route_a=excluded.route_a,route_b=excluded.route_b,revoked=excluded.revoked;
     END IF;
   ELSIF ty='responses' THEN
     IF d='null'::jsonb THEN DELETE FROM whistle.responses WHERE event=split_part(k,':',1)::uuid AND actor=split_part(k,':',2)::uuid;
     ELSE
       IF k IS DISTINCT FROM (d->>'event')||':'||(d->>'actor') THEN RAISE EXCEPTION 'response key mismatch'; END IF;
       INSERT INTO whistle.responses VALUES((d->>'event')::uuid,(d->>'actor')::uuid,(d->>'B')::boolean,d->>'note')
       ON CONFLICT(event,actor) DO UPDATE SET route_b=excluded.route_b,note=excluded.note;
     END IF;
   ELSE
     IF d='null'::jsonb THEN DELETE FROM whistle.entities WHERE kind=ty AND key=k;
     ELSE INSERT INTO whistle.entities(kind,key,doc) VALUES(ty,k,d) ON CONFLICT(kind,key) DO UPDATE SET doc=excluded.doc; END IF;
   END IF;
 END LOOP;
 -- No exact live location can survive an ended event, even on malformed batches.
 IF EXISTS(SELECT 1 FROM whistle.live_locations l JOIN whistle.events e ON e.id=l.event WHERE e.status<>'active') THEN RAISE EXCEPTION 'ended event has live location'; END IF;
 IF EXISTS(SELECT 1 FROM whistle.alert_recipients r JOIN whistle.events e ON e.id=r.event WHERE e.owner=r.actor) THEN RAISE EXCEPTION 'self recipient'; END IF;
 UPDATE whistle.state_meta SET revision=revision+1 WHERE singleton=true;
END $$;
REVOKE ALL ON FUNCTION whistle.lock_snapshot(),whistle.apply_changes(jsonb) FROM PUBLIC,whistle_client;
GRANT EXECUTE ON FUNCTION whistle.lock_snapshot(),whistle.apply_changes(jsonb) TO whistle_runtime;
INSERT INTO whistle.schema_version VALUES(4) ON CONFLICT DO NOTHING;
COMMIT;
