# Migrations and recovery · 12, 17

The reviewed SHA-256 manifest is database/manifest.json. Hash UTF-8 SQL normalized to LF. Keep names consecutive within each directory, never edit applied SQL and append new checksums only after review. CI compares prior Git paths as well as checksums. Provider tracking remains authoritative. This project's established CLI is Wrangler. Use npm run db:local for local work only.

| File and feature                   | Preconditions and expected change                                                           | Compatibility, cost and recovery                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| migrations/0001_metadata.sql · 07  | Empty application schema. Create metadata and insert schema=1. Seed environment separately. | One marker plus index overhead. Keep for both builds. Stop on wrong marker.                                     |
| test-only/0001_items.sql · 11      | Empty disposable DB. Create two tables, restricted ownership and range index.               | No data backfill. Fixture v1/v2 reads. Rebuild disposable DB on failure.                                        |
| test-only/0002_operations.sql · 15 | Existing synthetic owners. Add operation ledger and uniqueness.                             | No backfill or item changes. v1 rows remain readable. v2 creates require this table. Rebuild test DB if needed. |

Run npm run verify. Each Worker test gets its own disposable binding. Compare sqlite_schema on fresh and upgraded fixtures. Check existing rows and PRAGMA foreign_key_check. Repeat application must leave counts unchanged. The harness accepts simple semicolon-separated SQL only. Switch to a migration-aware parser before adding triggers or quoted semicolons.

For staging, require an approved commit, passing checks and npm run check:target. Confirm DB ID in the inventory. Serialize writes. List pending migration names, record UTC time and recovery bookmark before any schema change. Apply only reviewed files under database/migrations. Verify markers, migration names and the deployed build. Phase 2 has zero new remote migrations. Never bind the fixture worker to a remote database.

For future changes, expand first, dual-write where necessary, backfill by stable key in bounded repeat-safe batches and store migration ID, last key, processed count and status. Compare remaining rows and mismatches before switching reads. Review destructive cleanup separately. Deferring foreign keys does not prevent cascades.

## Recovery decision and quarantine

1. Owner confirms target, scope, timeline and recovery authority. Freeze deploys, writes and jobs. Capture current counts, schema and D1 Time Travel bookmark. Inventory valid changes after the recovery point. Prefer compatible code rollback or targeted forward repair.
2. The staging drill uses a single synthetic metadata marker. Use a unique key, verify absence, insert a known value, read it through restricted Wrangler, simulate a change with a value predicate, restore only that row and verify. Remove only the temporary marker created by the drill. Recheck health, readiness and marker counts. Record elapsed time and any loss.
3. An in-place [Time Travel restore](https://developers.cloudflare.com/d1/reference/time-travel/) overwrites the target and needs separate owner approval. Confirm actual plan and bookmark validity. Free history is normally seven days. Do not infer a production recovery guarantee. Never copy live records into staging.
4. Keep restored data quarantined. Check migrations, counts, required relationships, owner boundaries, duration and version invariants. Reconcile deleted IDs, expired data, revoked sessions, blocks and privacy changes from separately protected evidence covering the entire gap. Incomplete evidence keeps the feature closed. Rebuild derived views. The test in tests/unit/recovery.test.ts demonstrates synthetic deletion and expiry only.
5. Owner reviews discrepancies and signs off before re-enabling jobs and writes. Record observed loss and recovery time. Staging target under 60 minutes. Production RPO, RTO, storage choice and lawful retention remain open. No indefinite message or semester exports.
