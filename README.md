# YouFree 2.0

[Phase 11 readiness and evidence](docs/phase-11/README.md) tracks guest-preview verification and outstanding launch gates. Production remains closed.

[Phase 10 temporary messages](docs/phase-10/README.md) covers fictional friend conversations, first-view expiry and unread counts.

[Phase 9 shared event preview](docs/phase-9/README.md) adds invitation letters, guest responses, host edits and shared calendar entries to the fictional demo.

[Phase 8 Find Time](docs/phase-8/README.md) compares shared fictional availability and previews unsaved plans.

[Phase 7 fictional social preview](docs/phase-7/README.md) covers friends, inbox, discovery safeguards and invite-only groups.

[Phase 6 CEGEP timetables](docs/phase-6/README.md) covers schools, semesters, classes and calendar integration.

[Phase 5 personal calendar](docs/phase-5/README.md) covers recurring events, day availability and local persistence tests.

[Phase 4 guest preview](docs/phase-4/README.md) covers onboarding, profile photos, privacy choices and the Find Time landing page.

[Phase 3 identity and privacy checkpoint](docs/phase-3/README.md) covers local policy tests and authentication benchmarks. Public signup remains closed.

[Phase 2 data foundations and verification](docs/phase-2/README.md) use disposable databases and isolated browser fixtures.

The staging build serves a temporary guest preview, a status screen, a Worker API and two synthetic D1 markers. No account or calendar data is collected.

Use Node 24.21.0 with npm on Windows or Linux. From a fresh dev checkout run

```sh
npm ci
npx --no-install playwright install --with-deps chromium --only-shell
npm run verify
npm run dev
```

On Windows omit --with-deps. Open http://127.0.0.1:8787. Restart dev after client changes. Local development needs no Cloudflare login. Stop dev before testing to avoid competing for local SQLite files.

[Toolchain](docs/toolchain.md) · [Architecture](docs/architecture.md) · [API](docs/api-baseline.md) · [Environment inventory](docs/environments.md) · [Legacy](docs/legacy-inventory.md) · [Acceptance](docs/acceptance.md)

[Deploy](docs/runbooks/deploy.md) · [Recovery](docs/runbooks/recovery.md) · [Incidents](docs/runbooks/incidents.md) · [Cost](docs/runbooks/cost.md)
