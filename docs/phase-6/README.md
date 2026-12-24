# CEGEP timetable preview

Choose a school during setup or defer it. **Classes → New semester** works either way. Enter the first and last teaching dates, save a draft and add a class. A class may have multiple weekly or alternate-week meetings. Set a shorter meeting window under Meeting dates. For a single make-up session, add a meeting with the same first and last day and matching weekday. Confirm the semester to contribute to Calendar and busy time. Click a projected class in Calendar to change only that occurrence. Restore it from Classes.

Use synthetic data on [You2Free staging](https://you2free-staging.dd-dd-david00.workers.dev/). Reload and exit clear the in-memory preview. Run `npm run dev` on 127.0.0.1 for the isolated Phase 4 local guest with D1 persistence and second-tab testing. The disposable guest expires after 24 hours. Public calendar and academic APIs stay closed.

## Catalog and assumptions

The preview uses the 48 public CEGEPs as its starting coverage. The first static revision qc-preview-1 contains 65 selectable sites including main-campus defaults. The initial review used the [Québec public and private directory](https://www.quebec.ca/en/education/cegeps-private-colleges/studying/list-colleges), [Fédération membership](https://fedecegeps.ca/federation/a-propos/membres/) and [institution map](https://fedecegeps.ca/cegeps/carte-des-etablissements/) on 24 December 2026. Public English entries listed twice were deduplicated. Champlain and Lanaudière each have one parent and three choices. A main-campus label does not establish that an institution has only one building. Confirm the remaining locations, specialist sites, aliases and zones before release. Existing identifiers must be preserved on rename. Review catalog changes and increment the revision before deployment. The catalog is bundled with the app. No live school feed or enrollment verification runs.

Winter, Summer and Fall are provisional term labels. The school and date window are fixed when the draft is saved. New semesters may overlap and use another campus. The exclusive end is the day after the last teaching day. Each meeting inherits the semester campus. Enter institutional closures and substitute weekdays manually. No official template is applied automatically. The synthetic example follows [Dawson Winter 2027 day division](https://www.dawsoncollege.qc.ca/registrar/academic-calendar/winter-2027-day-division/). The two meetings, locations and student are fictitious.

## Data flow

Local GET and PUT on /api/v1/preview/me/academic require a completed guest setup. A bounded owner document stores semesters, private classes, optional codes and sections, stable meeting IDs and overrides. The preview limits each owner to ten terms, 16 classes per term, eight meetings per class and a 100,000-character normalized document. A conditional revision update and calendar revision run in one [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/). The most recent successful operation can be replayed. A conflicting write requires a fresh read. The calendar reads its candidates and timetable together, then resolves virtual class records using the Phase 5 engine. No personal event row is created. Class exceptions use the meeting ID and original school-local date. Editing a pattern that invalidates an exception requires restoring the exception first.

The internal evidence helper requires a current physical meeting, a room and explicit consent. It is not connected to a roster, a public route or other users. Room normalizer 1 folds case and selected Unicode dashes while preserving separators and leading zeros. There is no fuzzy matching or inferred enrollment.

## Transition and retention

New drafts do not affect other terms. Confirmed future terms appear on the calendar. A term ends at its exclusive local boundary. An ended predecessor can be explicitly retired against a currently active, non-overlapping successor. This hides the old projections and makes the old timetable read only. It preserves all stored classes. The proposed seven-local-day cutoff is displayed for review only.

The audit in backend/src/services/academic-audit.ts accepts one snapshot and a revision-qualified cursor, checks at most ten retiring terms per page and reports counts and lateness. It has no write access. It never targets a personal event, school catalog, viewer, profile, media, scores or another guest. Existing local guest expiry is independent. No cron, purge, deletion lease or production retention rule is enabled. Those require an approved scope, cutoff, notice, backup and recovery policy and an authenticated staging exercise.

## Checks

Run `npm run verify` with the local server stopped. tests/unit/academic.test.ts covers catalog identity, invalid sites, alternate weeks, room distinctions, draft and term boundaries, original-date overrides, DST, substitution, dry-run replay and retirement. tests/browser/academic.spec.ts exercises the two guest modes, campus selection, multiple meetings, local version checks, reload in a second tab, cancellation and restoration. Hosted persistent account isolation, physical device and assistive technology testing, large-scale D1 cost measurements and real rollover recovery remain open.
