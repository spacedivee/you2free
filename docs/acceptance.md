# Phase 1 evidence

Engineering owner is the dev maintainer (spacedivee), with Codex running the initial checks. For each revision use the Foundation workflow on that exact SHA and the Worker health build ID. Follow the deployment runbook for release evidence. Evidence from local runs cannot certify hosted settings.

| Gate  | Evidence and scope                                                                                                                                    |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1-01 | Legacy inventory resolved to Pages production revision. Owner rights and continuity sign-off pending. No legacy code copied.                          |
| F1-02 | npm ci and npm run verify cover local reproducibility, bundle and import checks.                                                                      |
| F1-03 | tests/unit rejects missing or mismatched release fields before generating config.                                                                     |
| F1-04 | tests/browser covers nested navigation, API errors, missing assets and cache headers. Worker test covers 405.                                         |
| F1-05 | tests/worker covers empty DB, migration, seed, mismatch, synthetic recovery and row verification. First migration has no previous application schema. |
| F1-06 | Asset allowlist and read-only check job. Secret scanning and hosted environment permissions require admin review.                                     |
| F1-07 | Staging depends on verify and protected environment setup. Automated deployment disabled by default. Hosted failure gate demonstration pending.       |
| F1-08 | Local marker recovery is separate from hosted rollback. Record remote evidence after release.                                                         |
| F1-09 | Synthetic failures emit a request ID and safe category in Miniflare. Account alerts and dashboard retention need owner review.                        |
| F1-10 | Playwright runs Chromium at 375 and 1280 pixels, keyboard retry and simulated 503 recovery. No formal accessibility certification.                    |

No release to main, production routing, purchases or Phase 2 authorization.
