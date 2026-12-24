# Phase 2 · Verification handoff

The deployed app retains the status screen. Only the disposable harness contains CRUD, actor simulation and synthetic screens. Start with npm ci and the browser installation in the root README, then npm run verify. npm run test:worker builds the test bundles required by the browser suite.

[ADR-003, dictionary and ERD](ADR-003.md) · [API and client behavior](api.md) · [Migrations and recovery](operations.md) · [Usage](usage.md)

| Feature | Evidence                                                           | Scope                                                                                                                         |
| ------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 11–12   | tests/worker/data.test.ts, plan.test.ts and scripts/migrations.mjs | Fresh, upgrade, no-op, indexes, FK, invalid intervals and restrictive delete                                                  |
| 13–14   | tests/browser/shell.spec.ts and tests/worker/data.test.ts          | Problem JSON, owner concealment, validation, projection, ties and private path denial                                         |
| 15      | tests/worker/data.test.ts                                          | Competing creates, mismatched keys, atomic rollback, zero-row edits, replay after delete and stale writes                     |
| 16, 33  | tests/browser/sync.spec.ts                                         | Independent clients, delayed load, empty, lost reply, same-key retry, draft conflict, disconnect, refresh and identity change |
| 17      | tests/unit/recovery.test.ts and operations.md                      | Quarantine until deletion evidence covers recovery. Full database overwrite requires separate approval.                       |
| 75      | Foundation workflow for this SHA                                   | Locked build, type checks, local Worker and Chromium. Staging smoke uses scripts/smoke.mjs.                                   |

Phase 1 evidence established dev write access, a reproducible build, isolated D1 and rollback. Manual staging releases remain gated on GitHub checks. Protected deployment, billing alerts and branch controls need owner review. No automatic production release. Review geographic handling, deletion evidence, limits, recovery objectives, authorization and account recovery before Phase 3. No private product schema or user endpoints were created.

## Initial evidence · 24 December 2026

[Foundation run 51517561950](https://github.com/spacedivee/you2free/actions/runs/51517561950) verified dev e34b937c22c59f89e4e409ca8d3d8413e5e7d99b. Local clean installation reported zero known dependency vulnerabilities. Nine unit tests, seven runtime tests and four Chromium tests passed in the initial local suite. No staging migrations were pending and the provider returned a recovery bookmark. Generated .staging.json is ignored by Git and Biome. Deployment still requires the clean dev, resource and revision guards.
