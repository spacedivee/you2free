# Query evidence and usage worksheet

Local Miniflare, 24 December 2026, two owners. tests/worker/plan.test.ts grows one owner's evenly spaced items. Rerun npm run test:worker after npm run build and inspect dist/test-only/measurements.jsonl.

| Items | New items | Seed rows written | First / last page reads | 50 projected items | First call ms |
| ----: | --------: | ----------------: | ----------------------: | -----------------: | ------------: |
|   100 |       100 |               300 |                 51 / 51 |            4,930 B |          85.1 |
| 1,000 |       900 |             2,700 |                 51 / 51 |            4,930 B |          67.9 |
| 5,000 |     4,000 |            12,000 |                 51 / 51 |            4,930 B |          66.7 |

EXPLAIN QUERY PLAN reported SEARCH fixture_item USING INDEX fixture_range (owner_id=? AND start_at_ms>? AND start_at_ms<?). The half-open overlap predicate rejects rows ending at the window start. The duration cap bounds the earliest eligible start. Advance by (start, ID) and fetch one extra row for continuation. The residual end predicate can scan more rows in sparse windows. The 2,000-read and 32 KiB sample budgets cover this workload only. Elapsed time includes local binding overhead. Seed cost excludes the operation ledger and is not a live billing measurement.

Owner + item uses the primary key with an owner predicate, at most one result. Create claims a unique owner/kind/key and joins back by item ID inside one batch. Guarded edits and deletes use a single ID, actor and expected version. No per-item lookups for list pages.

## Planning assumptions

At 1,000 daily clients × 20 measured pages, allow 1.02 million reads/day or 30.6 million in 30 days. At 10 synthetic item inserts each, expect 30,000 indexed seed writes/day or 900,000/month. At 5,000 clients the same model reaches 5.1 million reads and 150,000 writes/day. These exceed the [Free D1 daily allowances](https://developers.cloudflare.com/d1/platform/pricing/) of 5 million reads and 100,000 writes. Count other account usage, deduplication, maintenance and Worker requests separately.

At an assumed 512 bytes per indexed item, 300,000 retained items occupy roughly 154 MB before operation records and fragmentation. Compare with [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) of 500 MB per Free database and 5 GB per account. Review at 50%, reduce traffic or storage at 80%. No purchase authorized. Actual usage, retention and currency require owner review.
