# API v1 · Transport and state

The only deployed routes are public GET /api/v1/health and GET /api/v1/ready. No request body. The Worker entry owns these and projects shared/api.ts. Health returns status, service and build. Readiness retains Phase 1's status-only success and 503 unavailable with requestId. Throttling returns 429 with Retry-After. Unknown API paths including test and private paths return 404. Disallowed writes return 405 with Allow. Verify in tests/worker/runtime.test.ts and tests/browser/shell.spec.ts.

## Synthetic protocol

Only tests/fixture/entry.ts understands the test actor header. It is bundled separately under dist/test-only. Browser tests intercept synthetic URLs in Playwright and dispatch to Miniflare. There is no deployable seed, diagnostic write or test identity endpoint.

| Method under /api/v1/fixtures | Input and policy                                                                   | Result                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| GET                           | One encoded range JSON object, from inclusive and to exclusive. Active owner only. | 200 data and nullable next cursor.                                         |
| POST                          | JSON label, start, end. UUID Idempotency-Key. Owner from actor.                    | 201 and Location. Valid replay 200 with current authorized representation. |
| GET /{id}                     | UUID and current ownership                                                         | 200 data, concealed 404 otherwise.                                         |
| PUT /{id}                     | Same fields as create and quoted positive If-Match version                         | 200 new version. Stale 412.                                                |
| DELETE /{id}                  | Same owner and expected version                                                    | 204, stale 412. Replaying a deleted create gives 404.                      |

Contracts in tests/fixture/contracts.ts reject unexpected fields. JSON limit 4096 bytes even without Content-Length. Page size defaults to 50, maximum 100. V1 cursor carries start, ID, window and sort. Treat cursor fields as untrusted. Reapply actor and bounds on every page. A concurrent edit can move items between pages, so refresh after mutation. No snapshot isolation across page requests.

Errors use [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html) problem JSON with stable code, status, type, title, safe detail and request ID. Preserve no-store. Malformed JSON 400, missing actor 401, denied 403, concealed 404, key conflict 409, stale 412, oversized 413, unsupported media 415, invalid fields 422, throttling 429, internal 500 and unavailable 503. The Phase 1 readiness exception above is intentional. No body, SQL, exception or credential echo.

## Consistency

A single [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) claims the scoped operation, materializes only its fresh candidate ID and reads the scoped outcome. No check-then-write lock. A failed statement rolls back the batch. Updates and deletes use actor + ID + version predicates with RETURNING. A miss performs no side effects. Future notifications need a committed outbox identity, never a blind second statement.

TanStack Query 5.108.9 manages one in-memory client per active scope. No persisted private cache or offline write queue. Use 30-second freshness for active views, consider five minutes for future public catalogs. Retry transient reads once with jitter. Never retry writes automatically. After an uncertain create, reconcile with the original key. After a stale edit, reload, review and reapply. Cancel old queries and replace the client on identity changes. A cancelled request does not establish whether a write committed.

| Future change                   | Invalidate or remove                                                           |
| ------------------------------- | ------------------------------------------------------------------------------ |
| Calendar, series or exception   | Affected ranges, agenda, conflicts, free/busy and related class projections    |
| Friend, group, block or privacy | Remove disallowed data immediately. Recheck discovery and comparisons.         |
| Host edits and RSVP             | Invitations, participant state, shared calendars, event and availability views |
| Read or expiry                  | Conversation pages and unread counts                                           |
| Semester cleanup                | Affected academic projections only                                             |

Reserve auth/me for Phase 3, calendar/events for 5, schools/classes for 6, friends/groups for 7, availability for 8, events/invitations for 9 and messages/notifications for 10. No private route is authorized here. See [TanStack pagination example](https://github.com/TanStack/query/tree/main/examples/react/pagination) and [SQLite keyset comparisons](https://www.sqlite.org/rowvalue.html).
