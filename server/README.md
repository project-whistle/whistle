# Whistle backend — INFRA-006 B local prototype
Synthetic fixtures only. Not a real emergency service. Do not expose the port or ingest real user data. No cloud APIs or paid services. This is a local API development target, not a deployable backend. Node 22+; checked with Node 26.9 and PGlite 0.6.4.

## Run
From this directory:
- `npm ci` (when dependency registry access is available; existing cached installation works offline)
- `npm test`
- `npm start` (loopback only, port 8786, ephemeral DB; Ctrl-C stops)
- In another terminal, `node src/token.mjs 1` generates an expiring **synthetic-only** bearer token. Fixture IDs 1–16; the mock PINs are 123456 and 654321.
- `GET http://127.0.0.1:8786/v1/health` is unauthenticated. All other requests require the test bearer. Writes require UUID Idempotency-Key.
- For mobile simulator access use only a local development transport after review. No LAN binding or tunnel is provided.

## Design boundaries
A-stage API is the reference: global-infra/INFRA-006/API.md. Local mock uses PGlite with typed canonical tables for events, live locations, recipients, responses and budget ledger, plus private JSONB rows for other entities and a global serialized transaction. It is not yet the full planned normalized relational/PostGIS database or production per-operation RPCs. Real multi-connection application verification, production service-role security, provider handoff, pricing budgets and observability remain required. Seed credentials and secret are intentionally public test values; never reuse. No real push, SMS, maps, recording or storage. The CLI uses a fresh ephemeral DB each start; disk persistence is tested separately. No public admin routes. Evidence download is a JSON synthetic manifest only; grant read/revocation are proposed mock HTTP extensions rather than a frozen authorization protocol. Extensive retention/abuse controls, production backup and client integration are incomplete. Do not deploy to cloud until B follow-up and C authorization.

## B-R mock improvements
- Cursor pagination for three lists, signed and actor/path-bound. Expired idempotency entries are swept; mutable settings/device/friend/presence replays recheck current state and reject revoked or stale access rather than return cached private state.
- Outbox leases (10s), bounded 32 claims/tick and five attempts, retries and expiry. Provider calls occur outside transactions; real delivery is **not** exactly-once (provider must support idempotency; late acceptance is possible).
- Evidence-only export access with bearer plus `X-Whistle-Evidence-Session`, explicit owner revocation `DELETE /v1/events/{event_id}/evidence-grants/{grant_id}` (proposed contract extensions); grant creation includes grant_id. No real binary evidence; response is a synthetic manifest. Do not treat the mock as final or production secure.
- Additional uniqueness indexes; synthetic logical snapshot roundtrip only, not production backup tooling.
- CI uses a disposable PostgreSQL 16 service to verify migrations, ACLs and concurrent DB connections. A separate CI-only test now uses a restricted PostgreSQL login and independent pools. It must pass before claiming real PostgreSQL app integration. Public project CI only; no cloud or deployment credentials.


## B-R hardening, 2026-12-30
- Migrations 003/004 add the typed push ledger and canonical event/live-location/recipient/response relations. Populated legacy data migrates atomically; invalid data aborts. Client role cannot execute the private RPCs, runtime cannot directly read private tables. Current private snapshot/change RPC remains broad; **not production least privilege**. Remaining tables and geographic matching are mock.
- Sender budget: 5,000 global and 200 per owner per UTC day (synthetic attempts, not USD). The debit commits before I/O, duplicate lease dispatch is rejected, a crash can conservatively consume an attempt. Exhaustion marks that push failed, never prevents event creation, and owner view uses existing partial/unconfirmed states. Real provider costs and delivery are not proven.
- Active create receipt survives 48h cleanup while its event remains active; expired grants and other expired records are swept. No raw secrets/precise location in internal aggregate metrics.
- Optional Mac-only persistence: set `WHISTLE_MOCK_DB_DIR=./data/mock-db npm start` (gitignored). Optional `WHISTLE_MOCK_METRICS=1` logs aggregate counts every 30 seconds; no HTTP admin route. Never set a production DB path. Defaults remain ephemeral, loopback only.
- Physical synthetic PGlite backup/restore test preserves typed state, push budget and ACL. PostgreSQL CI additionally exercises pg_dump/restore into a separate disposable database; result pending actual runner execution.
- CI-only pg@8.16.3 installed in ephemeral runner without changing npm lock; no production driver dependency or runnable production deployment. Default npm test does not require network.

### C1-A pre-adaptation (synthetic only)

`src/fetch-adapter.mjs` provides a bounded Fetch transport tested in Node with injected mock auth and core; its default Worker export always returns 503, including health, and scheduled is a no-op. No deployment manifest, public endpoint, database credential or real provider. `state-store.mjs` separates portable transaction logic from PGlite/filesystem; `postgres.mjs` imports only the portable store. `test/pilot-sql-smoke.sql` is an administrator-only, rollback-only SQL smoke for an empty isolated database (not a runtime-role or concurrency acceptance).

Pending: native workerd harness, nodejs_compat with compatible PG driver and a dedicated restricted login, multi-connection tests, actual restore, runtime CPU measurement (particularly scrypt), bounded durable scheduling, auth/secret separation, cost limits and isolation. Do not weaken PIN hashing to meet free CPU constraints. Never deploy this branch or enable cloud business routes. No cloud endpoint is provided to the app.

### C1-A follow-up, 2026-12-31
Disposable PostgreSQL 16 CI on e8633627a12a6eb0dc990633b0ba11ce066159f6 ([run 6](https://github.com/project-whistle/whistle/actions/runs/52883397218)) passed the PGlite regression, real PG migrations/ACL/concurrent connections, restricted-login application integration and physical pg_dump/restore. Dedicated managed PostgreSQL 17 synthetic pilot role behavior and separate-session lock/budget contention also passed, with fixture cleanup. See test/pilot-db-acceptance.md for reproduction; independent managed application login and managed restore remain unverified. Native workerd CI-only harness uses Miniflare and an isolated fake core, with no deployment or external provider; native results must be confirmed via the new CI run. PIN CPU, native PG driver, production narrow RPC, cloud monitoring and actual RN integration remain gates. Default Worker remains hard locked, no cloud URL.

## F4-B mock HTTP protocol 0.2 (2027-01-01)
Default local startup is now relative-location mode. `npm ci && npm test && npm start` listens only on loopback port 8786, ephemeral DB by default. `GET /v1/health` reports `api_version: "0.2"`. Explicitly set `WHISTLE_MOCK_LOCATION_MODE=legacy` for old contract regressions (0.1); do not reuse the same persisted DB across dialects. No automatic fallback. No cloud.
- Authenticated `GET /v1/location-clock` returns `{time_anchor, server_time, expires_in_ms:60000}`, no-store; per-account 30/minute, global 300/minute, 429 Retry-After 60. Only acquire a new trustworthy fix after obtaining an anchor. The token binds actor and issuance time, not GPS authenticity.
- Create/PUT location uses `{lat,lng,accuracy_m,age_ms,time_anchor}` (age integer 0–60000 ms). Coordinates and accuracy bounded as before. Valid-shaped but unusable anchor: creation keeps active, null location and unconfirmed notification; update returns 409 STALE_LOCATION. Bad/mixed fields 400; send null when age cannot be established. Server stores conservative captured_at based on max(relative age, server anchor age); clock skew is not a location freshness criterion. Never refresh age/anchor on replay.
- New owner-only GET `/v1/events/{id}/location` returns `{accepted_seq,revision,location_status}`; first seq=1, subsequent exactly current+1. Conflict 409 STALE_LOCATION: read current seq, get fresh anchor/fix, new key. Do not retry automatically with altered body. Identical successful PUT replay returns current metadata without renewing location or triggering notification. Ended: 409 EVENT_ENDED; other actors: 404. POST same-key replay preserves event and permissions. Fresh location recovery can rematch new eligible recipients, without duplicate notifications for previously matched recipients.
- Synthetic matching and outbox delivery only. Existing `accepted` is mock provider acceptance, not real notification delivery. Default Worker remains closed, no cloud business API. Actual managed TLS role/restore and Worker production CPU/driver/RPC safety remain open.
