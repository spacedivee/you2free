# Phase 3 · Identity and privacy review

**Development checkpoint. Public signup is closed.** The approved deployment still exposes only GET /api/v1/health and GET /api/v1/ready. The access modules are independently tested building blocks. No deployed caller can present a synthetic actor. The existing production website remains separate.

[Authentication decision and benchmarks](ADR-004.md) · [Data protection and operational review](privacy.md)

Run npm ci, install Chromium as in the root README, then npm run verify. Run npm run bench:identity separately on an idle machine. Measurements are written to dist/test-only/identity-benchmark.json. No application data or Cloudflare login is required.

## Verification matrix

| Feature | Evidence                                                                                                                                                    | Unresolved gate                                                                                                           |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 18      | tests/unit/identity.test.ts covers canonical handles and password length. tests/worker/identity.test.ts races case variants in D1.                          | A reviewed username-only adapter, real blocklist, registration, login, change and recovery are pending.                   |
| 20      | tests/unit/session-policy.test.ts checks epoch, revocation, environment, ownership, inactivity, absolute expiry and recent proof.                           | No token issuance, cookie, persistent session store, device management or two-browser authentication yet.                 |
| 23–24   | tests/unit/identity.test.ts contains the executable actor matrix. The Worker tests check private defaults, versioned updates and stale writes after freeze. | Bind authoritative actor and relationship facts on every real operation.                                                  |
| 25      | Mocked Siteverify success, denial, wrong host/action, expiry, replay and outage. Concurrent D1 budget test.                                                 | Live widget, edge limits, account pseudonyms, cleanup, capacity and numeric thresholds require approval and hosted tests. |
| 26      | Directed block/unblock, minimal receipt, assigned reviewer only, triage and evidence deadline in disposable D1.                                             | No moderator account, report intake, staffing, production escalation or appeals workflow.                                 |
| 27      | Freeze increments the account epoch. Retried cleanup deletes synthetic settings only. Case data survives. Phase 2 tests demonstrate restore quarantine.     | Hold at deletion_pending. External controls, shared ownership, deadlines and final erasure remain under review.           |
| 75      | Browser tests check that closed paths return 404 without cookies. scripts/assets.mjs excludes fixture tables from public and server output.                 | Hosted negative and positive authentication journeys require the adapter gate.                                            |

## Schema and policy ownership

database/test-only/0003_safety.sql follows 0002_operations.sql only in tests explicitly requesting migration 3. It creates six empty STRICT tables with no backfill. Its checksum is in database/manifest.json. Rebuild disposable D1 on failure. No schema change is authorized on remote DBs. IDs stand for synthetic subjects, never sessions. D1 owns uniqueness and version constraints.

- fixture_identity owns the canonical handle, state and epoch. fixture_preferences starts private and incomplete. Settings updates are scoped by active identity, epoch and revision. Each opt-in remains independent.
- fixture_block is a directed unique pair. Either direction vetoes ordinary access. Clearing a veto does not grant friendship. Future contact writes must repeat current state and block predicates at commit.
- fixture_case separates reporter and subject from the evidence projection. An operator needs a separate authenticated reviewer context and current assignment. Test IDs are constants, never a public role selector.
- fixture_cleanup checkpoints partial removal by stable ID. A pending identity cannot resume activity. fixture_budget uses 4,096 synthetic slots and a temporary five-hit minute window. Expired slots reset on access. It proves atomic admission only. Shared-bucket collisions, time boundaries and real campus traffic require separate evaluation.

## Future integration

Unknown actions deny by default. Derive immutable actors only through the reviewed adapter. Require owner checks for private details and recent proof for deletion. Enforce onboarding except for setup, exit and rights. Reviewers receive no general access to accounts or calendars. Filter projections before serialization. Discovery stays closed unless both opt in, a match exists and age/trust policy is approved. Denied availability returns no projection, never a free interval.

Future host, invitee, membership, socket and message operations each need their own tested policy. Never extend a report assignment to other resources. Clear stale private queries on revocation and identity changes. Use the Phase 2 recovery controls and deployment runbook. Do not start Phase 4 until this checkpoint has been reviewed.
