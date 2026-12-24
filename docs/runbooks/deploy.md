# Staging release

Only dev may deploy. Require Foundation / verify, protected branches, main review, no force pushes or deletion, restricted staging reviewers and dev-only environment rules. Confirm no duplicate Workers Builds trigger. Pin actions to reviewed SHAs per [GitHub guidance](https://docs.github.com/en/actions/reference/security/secure-use). Set STAGING_ACCOUNT_ID and STAGING_DATABASE_ID from scripts/target.mjs and staging secret STAGING_DEPLOY_TOKEN. Enable repository variable STAGING_ENABLED=true only after controls are active. No automatic production path.

For first supervised release, run npm ci and npm run verify on the exact dev commit. Confirm Worker name, account, database ID, previous version and pending SQL in Cloudflare. Set the five target fields from scripts/target.mjs and BUILD from git rev-parse HEAD. Use npm run check:target and the staging workflow's Wrangler commands with an authenticated operator. Never use bare deploy. Verify with node scripts/smoke.mjs. Serialize deployments. Stop on any failed step.

Record owner, approval, branch, SHA, versions, migration list, binding reference, test run, deployment version, smoke result, limitations and recovery decision in the release record. Retain only sanitized evidence. No production promotion.
