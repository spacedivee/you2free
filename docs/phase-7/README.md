# Phase 7 · Fictional social preview

At [You2Free staging](https://you2free-staging.dd-dd-david00.workers.dev/) finish setup, choose **Friends** and use **Viewing as** to play either side of a request. Everything in this section belongs to a simulation with six fictional roles. It never contacts real students. It cannot read the guest's name, timetable, privacy preferences or contacts. Refreshing or exiting ends the hosted simulation.

## Try a complete flow

1. Alex starts with one sample friend and an incoming request. Dismiss the inbox notification, then accept the request in Requests.
2. Look up **@sam.s** and send a request. Change to Sam Silva and accept it. Switch back to Alex to see the acceptance.
3. Create a private group, choose Sam and confirm the invitation. Switch to Sam to join. The owner can offer a transfer. The recipient must accept it. A group does not grant calendar access.
4. Under Classmates enable demo discovery. Try dismissing a suggestion or turning discovery off again. Mutual friend suggestions can remain separately. Blocking ends the friendship and prevents contact. Unblocking leaves the pair disconnected.

## Scope and data flow

- Hosted guest → in-memory fictional graph → policy-filtered role view. No social API is deployed. The actor selector is a simulation control. It has no connection to account switching or authentication.
- Local development → Phase 4 completed guest → private GET or POST /api/v1/preview/me/social → one D1 document per guest. Run `npm run dev` on 127.0.0.1. Local guest expiry cascades to the demo document. Tabs of the same guest share the selected role. No command can name a different guest. The public worker bundle excludes the local repository and its migration.
- Each mutation checks a snapshot revision. A single conditional write commits membership, relationship and inbox changes together. Replaying the last operation with an identical payload returns the current result. A stale operation needs refresh. The storage choice keeps the six-actor preview bounded. A live implementation requires separate owner-scoped tables, indexed lookup, durable idempotency records, recipient cursors and server identity.
- The inbox projects only current visible sources. Dismissal affects only that notification. Mark-all applies to the displayed revision. The preview keeps up to 30 notices per role, with a 30-day lifetime for generated notices. Friend requests use one canonical pair and a fresh request ID. Crossed requests require explicit acceptance. Decline and cancellation suppress another request for 24 hours.
- The six-role demo supports 12 groups. Owners invite accepted friends only. Losing eligibility closes pending invitations. An existing blocked pair makes the shared group restricted to those participants. The view hides title, members, invites and selection. A member may leave and the owner may archive. Archiving drops the simulated group. Ownership transfer clears pending invitations.
- Reports stay inside the simulation. No moderator receives them. Successful lookups, sends, invitations and reports have separate per-role budgets of 12 per minute. Suggestions can be dismissed for seven days. These caps and time windows are provisional.

## Matching and privacy review

Purpose is to let someone send a friend request without revealing a roster. Exact username lookup also works with discovery off. The sample uses a fixed February 2027 reference date for deterministic results. Only the synthetic caller enables the cohort flag. The matcher defaults closed. It reuses Phase 6 evidence, school-local dates and timetable adjustments. Both sides must be active, visible, approved and opted in. It checks exact school, campus, term, room and time, conflicting course metadata, alternating weeks and at least two regular dates over nine weeks. It ignores one-off moves as evidence. It bounds work per side and caps the distinct class signal. It never sends location, time, course metadata, mutual identities or numeric scores in suggestion cards.

A real enrollment claim could be fabricated and reveal proximity. Live discovery, real notifications and production data remain disabled pending account recovery and authentication, age and cohort policy, privacy and youth review, moderation staffing, retention and cross-border review, abuse testing and explicit owner approval. Consider keeping exact username lookup alone until trust is established. The current guest isolation tests do not establish real-account safety. Live block and suspension handling must also cover images, search, hidden groups and permission changes. Group selection must independently check current sharing grants. There is no automatic comparison, messaging or event invitation delivery.

## Verification and references

Run `npm run verify` with dev stopped. The suite covers exact lookup, crossed requests, notification dismissal and stale reads, block and unblock, matching parity, deduplication, shared groups, transfer acceptance, withdrawal, operation replay, version conflict and separate guest contexts. Browser checks exercise both guest modes from 320 to 1440 pixels. Remaining gates include physical devices and assistive technology, large-graph query plans, failure injection, moderation and real authenticated multi-device safety tests.

The design draws on [Cloudflare D1 transaction behavior](https://developers.cloudflare.com/d1/worker-api/d1-database/), [OWASP authorization guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [Discord’s username request flow](https://support.discord.com/hc/en-us/articles/218344397-How-do-I-add-friends-on-Discord).
