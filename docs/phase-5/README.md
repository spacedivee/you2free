# Phase 5 calendar preview

Finish the guest setup at [You2Free staging](https://you2free-staging.dd-dd-david00.workers.dev/) and choose **Open calendar**. Use sample events. Staging keeps them in the current tab until reload or exit. To try local persistence, run `npm run dev` and use http://127.0.0.1:8787. The same local guest can open a second tab. Its disposable D1 data follows the Phase 4 guest expiry and cleanup rules.

## How to try it

1. Select a Monday and create a Busy academic lab. Choose Weekly, add Wednesday and set an ending date. Set the interval to 2 for alternate weeks.
2. Add a conflicting appointment. The warning lets you save anyway. View Day to see availability. Hiding the academic category leaves Busy time intact. Tentative occupies a separate segment and Free events do not block time.
3. Open a class and move only this occurrence. Cancel a different one, then open Series exceptions to restore it. Changing a series in a way that would orphan exceptions requires restoring the affected dates first.
4. Compare Month, Week, Day and the 14-day Agenda. Agenda is the initial view on small screens. Find Time remains the homepage.

## Calendar contract

The local Worker resolves the guest cookie and requires completed onboarding. GET /api/v1/preview/me/calendar takes start, end (exclusive) and zone. It reads a revision and indexed candidates in one [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/). Only the local owner receives series, resolved instances and coverage. POST accepts an id, version, action, optional original key and value. The local database scopes the event UUID to its owner. Repeating an identical create is safe. Reusing its UUID with different data fails. Subsequent changes require the current version. A deletion clears the payload and retains the version and original digest until guest cleanup. The mutation and revision increment run in one batch. Browser tabs broadcast refresh signals without event details.

The local preview stores exceptions with their parent in a versioned JSON payload. An index on owner and date bounds covers moved dates. This keeps one write atomic. Date-only events stay on the chosen dates. Busy time uses midnight boundaries in their own zone. For timed events the editor requires a fold choice when a time occurs twice. Generated slots use the earlier fold and report nonexistent local times. Short months skip impossible dates. Cancelled instances consume a count. Conflict checks cover the first 31 days for a series, run after a short delay and remain advisory. The preview checks the proposed changes against the resolved owner calendar in the browser.

The design follows [Temporal disambiguation](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal/PlainDateTime/toZonedDateTime), [RFC 5545 recurrence examples](https://www.rfc-editor.org/rfc/rfc5545#section-3.8.5.3) and [Google Calendar's original start identity](https://developers.google.com/workspace/calendar/api/guides/recurringevents). No external calendars are connected.

## Limits and evidence

Requests cover up to 62 days. Event spans use at most 31 date increments. The preview caps exception count at 60 per series, rule count at 1,000 and expansion at 6,000 periods and 1,200 returned slots. D1 also rejects over 250 matching records. Dense reads fail closed and require a narrower range. Pagination and production-scale exception indexing are deferred. Availability is unknown on a failed read or skipped local time.

Run `npm run verify` with the development server stopped. Run `node scripts/calendar-benchmark.mjs` for five synthetic samples per size in Node with in-memory SQLite. The query plan used preview_range. One local run produced these medians. Repeated wall times share projections within each request.

| Saved records | 30 days | 62 days | 62-day slots | 62-day JSON bytes |
| ------------- | ------: | ------: | -----------: | ----------------: |
| 100           |   56 ms |   76 ms |          161 |            80,815 |
| 500           |   50 ms |   95 ms |          249 |           110,904 |
| 2,000         |   85 ms |  120 ms |          481 |           184,725 |

These timings exclude network and rendering. Hosted Worker CPU, D1 rows scanned and written, latency percentiles and cross-device persistence still require isolated account-backed tests. The public Worker keeps calendar endpoints closed. Keep production, billing and DNS unchanged. Real account testing, physical phone and screen reader checks remain open. The calendar does not publish availability to other people or project school schedules.
