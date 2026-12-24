# Privacy assessment draft · revision 1

Scope is synthetic development only. Before live use, name the operating entity, privacy officer, reviewer and appeal contact. Have qualified counsel assess Quebec and federal applicability, age, consent, data transfers, retention and incident obligations. This draft cannot authorize collection.

## Decisions and risks

Consult [Quebec P-39.1](https://www.legisquebec.gouv.qc.ca/en/document/cs/P-39.1), particularly sections 3.3, 4.1, 9.1, 14, 17 and 32. Assess the project and transfers before collecting personal data. Review special rules for minors under 14 and appropriate safeguards for older teens. CEGEP attendance is not proof of age, school identity or authorization. No minimum age has been adopted. Do not collect birthdates or ID scans by default. Prepare clear notices and an accessible refusal path for each optional purpose.

Review Cloudflare Workers, D1, Time Travel, logs and Turnstile, including service locations, sub-processors, contracts, retention and access. ENAM is not a Canadian residency guarantee. Keep all real user information out of GitHub and test environments. Do not enable analytics, profile images, location collection or email identity in this phase.

| Proposed record and purpose                            | Access and minimum projection                                              | Retention trigger and verification                                                                                                      |
| ------------------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Handle and stable ID for login                         | Identity service and account holder. No public directory.                  | Freeze immediately on deletion. Review reuse and expiry before removal.                                                                 |
| Adaptive verifier, recovery digest and session digest  | Authentication service only. Never expose in DTOs or logs.                 | Revoke at password change, loss, expiry or deletion. Verify all devices denied. No recovery store until approved.                       |
| Preference flags, policy revision and consent evidence | Account holder and policy enforcement. Discovery and sharing start off.    | Withdraw immediately. Review minimal proof retention and verify caches cleared.                                                         |
| Anti-abuse counter and challenge                       | Short-lived pseudonymous slots. Token goes to Siteverify only.             | Discard token immediately. Synthetic counters reset after one minute of window time. Real thresholds and cleanup require load evidence. |
| Block pair                                             | Blocker and policy service only. Never reveal blocker to target.           | Remove on unblock subject to safety review. No automatic relationship restoration.                                                      |
| Report, bounded context and case actions               | Reporter receipt only. Assigned reviewer receives necessary evidence only. | Review at resolution or expiry. Define deadline and justified holds before collection. Verify restricted access after expiry.           |
| Deletion control and cleanup checkpoint                | Restricted job and privacy lead                                            | Keep minimum evidence outside restored data for the approved recovery horizon. Require independent reconciliation before reopening.     |
| Logs and privacy requests                              | Restricted operational metadata and separate case register                 | Establish owner, retention, lawful holds and purge evidence before collecting content.                                                  |

## Threat and safety review

| Threat                                                  | Required control and current gap                                                                                                                                   |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Duplicate signup or stale login after password change   | Database uniqueness and epoch-conditioned writes. Credential transition and concurrency review pending.                                                            |
| Unauthorized cross-account access or stale relationship | Resolve current state, scope every query, guard writes and deny unknown actions. Synthetic tests cover decisions only.                                             |
| School or location inference                            | No discovery by default. Never project classroom, roster, calendar title or unavailable reason. Require independent opt-in, affiliation safeguards and age review. |
| Repeated expensive requests                             | Coarse location controls plus shared account budgets, challenge and capacity monitoring. No blanket campus ban or durable lockout based on external attempts.      |
| Excessive reviewer access                               | Separate operational authentication, assignment, expiry, decision audit and appeal. No general profile, calendar or conversation browsing.                         |
| Backup resurrection                                     | Quarantine incomplete restore evidence. Reconcile frozen identities, credential epochs, session revocations, blocks, withdrawn permissions and expiry.             |

## Operating procedures

**Rights register template** — request ID, type, received UTC, authority check, due date, assigned lead, status, response date, temporary-copy deletion and exception basis. Offer a verified contact independent of login recovery. Check authority proportionately, retrieve only relevant data, redact third parties and deliver securely in a structured format where applicable. Assess the 30-day deadline under section 32 where applicable. Do not recreate legacy sharing.

**Incident register template** — incident ID, detection time, scope, affected categories, containment, harm assessment, owner, decision and notification timeline, remediation, verification and evidence expiry. Restrict access and preserve minimal evidence. Revoke affected sessions and credentials. The lead assesses serious harm and required regulator or individual notifications, including youth escalation. Never post incident data in CI logs.

**Synthetic tabletop** — a recovered snapshot predates a block and account freeze. Keep affected projections closed. Consult independent evidence, apply revocations, discard derived caches, verify denial from both actors and require owner sign-off. With incomplete evidence remain quarantined. The local recovery unit test demonstrates this rule on synthetic deleted and expired rows. No notification or legal filing was made.

**Deletion review** — confirm recent proof, explain effects, issue an idempotent receipt and freeze first. Keep shared event ownership and evidence holds separate from personal removal. Resume bounded jobs by checkpoint and verify references. Do not reopen until independent controls are reconciled. Physical deletion, deadlines, job scheduling and storage location remain unapproved.
