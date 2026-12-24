# Recovery

Stop on build or migration failure. Inspect migration state before a forward fix. Add numbered migrations without modifying applied SQL. Rehearse empty and prior-schema upgrades with synthetic records. Query SELECT key,value FROM metadata ORDER BY key and verify environment and schema. Preserve old columns through the compatibility window. See [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/).

On smoke failure freeze promotion. If the schema remains compatible, use the staging Worker deployment history to roll back to the recorded good version and repeat smoke with the old SHA. Otherwise deploy a compatible fix. Code rollback leaves D1 untouched.

Only the owner can approve database restoration. Pause writes, record a recovery point and assess newer changes and deletion obligations. Rehearse on isolated synthetic data. Check the dashboard recovery window, restore only to the approved point, reconcile intervening writes and deletions, verify markers and smoke, then resume. Never reset a remote database by default.
