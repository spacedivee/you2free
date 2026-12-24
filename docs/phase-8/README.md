# Phase 8 · Find Time guest preview

Complete setup, select Maya Roy and check availability. To try a group, create one in Friends, invite Maya, accept in her demo role and switch back to Alex. Maya shares her sample schedule with Alex by default. Use Stop demo sharing in Maya’s Friends view to withdraw it. Other pairs need an accepted friendship and an explicit directional grant. Older local simulations start without grants.

## Scope and data flow

- The organizer uses their Phase 5 guest calendar including Phase 6 classes. Other profiles use fictional Toronto schedules only. Changing demo roles changes the selection context. No other person can read the guest’s calendar.
- Hosted staging runs entirely in browser memory. Reload or exit clears the session. Only local Wrangler serves POST /api/v1/preview/availability/compare. The viewer comes from the existing local guest session. Responses use no-store. The route resolves the roster before reading events and checks viewer, social and calendar revisions again after calculation. No new tables or external scheduling services.
- A group requires membership, unrestricted visibility and a grant from every other member. Missing permissions, a stale revision or incomplete coverage return an unavailable result without a roster, hidden counts or reasons. Read errors clear results. The response carries times, permitted demo IDs and whole-meeting statuses. Titles, private event IDs, notes and locations stay out.
- Drafts are disposable in-memory previews. Selecting a suggestion rechecks the time and attendance. Manual planning starts blank even when there is no match. Edits never save or invite. Phase 9 owns creation, invitations, RSVP and final revalidation.

## Version 1 defaults

Up to 12 people including the organizer, 31 local dates, 15–720 elapsed minutes. Daily hours are optional same-day constraints. With hours disabled, touching included dates can connect. Skipped or ambiguous hour boundaries need a new choice. Instants use Phase 5 integer epoch milliseconds and IANA display zones. Calendar spans are half-open. The start domain includes the last feasible instant, preserving exact fits.

The organizer is required. Rank by whole-duration free count, then tentative count in flexible mode, then earliest start. Strict alternatives can show unavailable friends, with tentative time excluded from the confirmed count. Show up to three representative starts per date, 20 total and 60 common windows. Input changes, focus changes, visibility changes, offline events and known mutations clear results. Expire after two minutes and refresh on demand.

## Evidence and open gates

Run npm run verify. Planner tests cover the worked example, cancellation, DST, singletons, rotating attendees, stale and blocked selections, missing coverage and 400 comparisons against a discrete oracle. One Windows Vitest run took 76 ms for the comparison alone on 12 synthetic calendars with 24,000 aligned segments over 31 days. This excludes I/O and recurrence expansion. Browser tests cover local D1, denial, hosted-style memory, draft behavior, no match and widths down to 320 px.

Account recovery and real multi-account access remain deferred. Cross-device revocation, staging D1 concurrency, real workload latency and cost, rate limits for public comparison and manual assistive technology testing remain release gates. No public comparison API, paid backend, advanced heatmap or production rollout.

## References

[Google Calendar freeBusy](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query) informed the separation of busy periods and read errors. [Microsoft Graph findMeetingTimes](https://learn.microsoft.com/en-us/graph/api/user-findmeetingtimes?view=graph-rest-1.0) provides a real-world example of duration and attendance constraints. The deterministic rank here follows the YouFree specification. [Cloudflare D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) covers the underlying local calendar read.
