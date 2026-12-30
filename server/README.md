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
A-stage API is the reference: global-infra/INFRA-006/API.md. Local mock currently uses PGlite private JSONB entity rows + a global serialized transaction, not the planned normalized relational/PostGIS database or production per-operation RPCs. Real multi-connection isolation, service-role security, migration CI, durable provider handoff, production budgets and observability remain required. Seed credentials and secret are intentionally public test values; never reuse. No real push, SMS, maps, recording or storage. The CLI uses a fresh ephemeral DB each start; disk persistence is tested separately. No public admin routes. Evidence download is a JSON synthetic manifest only; grant read/revocation are internal test helpers rather than a frozen HTTP authorization protocol. Pagination, extensive retention/abuse controls, backup export restore and client integration are incomplete. Do not deploy to cloud until B follow-up and C authorization.

## B-R mock improvements
- Cursor pagination for three lists, signed and actor/path-bound. Expired idempotency entries are swept; mutable settings/device/friend/presence replays recheck current state and reject revoked or stale access rather than return cached private state.
- Outbox leases (10s), bounded 32 claims/tick and five attempts, retries and expiry. Provider calls occur outside transactions; real delivery is **not** exactly-once (provider must support idempotency; late acceptance is possible).
- Evidence-only export access with bearer plus `X-Whistle-Evidence-Session`, explicit owner revocation `DELETE /v1/events/{event_id}/evidence-grants/{grant_id}` (proposed contract extensions); grant creation includes grant_id. No real binary evidence; response is a synthetic manifest. Do not treat the mock as final or production secure.
- Additional uniqueness indexes; synthetic logical snapshot roundtrip only, not production backup tooling.
- CI uses a disposable PostgreSQL 16 service to verify migrations, ACLs and concurrent DB connections. Application integration remains PGlite (not full real PostgreSQL integration). Public project CI only; no cloud or deployment credentials.
