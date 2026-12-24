# Phase 10 · Temporary messages in the fictional preview

Open Messages, pick Maya Roy and write a sample message as Alex Chen. Switch Viewing as to Maya, inspect the badge or inbox, then open Alex’s conversation. Only the last action can record a view. Use invented text. This is one private simulation, with no real recipients.

## Preview behavior

- Accepted friends only. The current actor, friendship edge ID, active profiles, both block directions and social revision determine access. Removing a friend or blocking ends that generation. Reconnecting does not restore its messages.
- Plain text up to 2,000 UTF-8 bytes. Send with the button or Ctrl/Command + Enter. No files, previews, group chats, invitation sharing or external alerts. Safety flags the demo profile only. It does not copy message text or contact a moderator.
- Only inbound bubbles in an open, visible document qualify. At least half the bubble or 80 pixels of its height must intersect for roughly half a second. Record view is also available by keyboard. Only the accepted recipient acknowledgement starts the timer. A view does not prove attention.
- Both participants lose access at the first recorded view plus 86,400,000 ms. Unseen messages use a provisional 30-day deadline. A first view just before that deadline starts a full day. A screenshot or previously copied text cannot be recalled.
- The hosted preview uses tab memory and resets on reload or exit. Local Wrangler uses a private guest session lasting up to 24 hours. These shorter preview lifetimes take precedence. Hosted timing uses the browser clock and local D1 timing uses the Worker clock. Neither is a production retention promise.

## Isolation and limits

The staging Worker has no message routes or message tables. Local-only POST /api/v1/preview/messages supports counts, history, send and seen. All operations require the existing guest session and completed setup. Revision and session predicates guard the local D1 batch. A sender-scoped random operation ID deduplicates retries within the local guest lifetime. A different body with the same live operation fails. Queries return at most 50 bubbles ordered by integer sequence. Receipts cover up to 50 visible IDs. A simulation holds up to 500 live messages with a 20-send per minute limit per actor.

Ordinary notices contain no message content. Unread badges are derived. The local browser broadcasts a generic refresh hint across same-origin tabs, then checks the current session again. The demo has a single active role across local tabs. Offline mode has no durable queue. Reloading, losing access or changing role can discard unsubmitted text.

The local schema is additive. Expiry is enforced on reads independently of cleanup. Local requests remove up to 50 expired rows and up to 50 rows from expired sessions per pass. A dormant local database can retain inaccessible rows until another pass. Explicit exit removes that session’s messages. No scheduled remote jobs are installed.

## Evidence and release gates

Run npm run verify. The deterministic tests use synthetic clocks for exact expiry, a last-millisecond view, idempotency, friendship changes, byte limits and pagination. Browser coverage includes badge-only access, visible versus offscreen IDs, retries, block, narrow screens, text rendering and both preview adapters. A local in-memory SQLite check with 500 synthetic messages and 100 iterations used the history, unread and expiry indexes. Observed p95 for the simplified queries was 0.148 ms, 0.463 ms and 0.004 ms respectively. Unread grouping used a temporary B-tree. These exclude network, authorization and Cloudflare execution.

Before enabling real users, complete authentication and recovery, consent and retention review, case-scoped reporting, server feature controls, independently authenticated devices, WebSocket authorization and reconnect testing, durable receipt and cleanup scheduling, accessibility review and real D1 load and cost measurements. No paid service is enabled here.

For recovery, keep message endpoints disabled in a restored environment. Discard ordinary demo messages and sessions before reopening a restored copy. Verify that old sessions, cursors and operations cannot expose restored content. Test restore isolation and retention with synthetic fixtures before any production rollout. An actual remote restore has not been performed.

References include [Cloudflare D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/), [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/), [MDN visibility timing](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API/Timing_element_visibility) and [Signal’s disappearing-message guidance](https://support.signal.org/hc/en-us/articles/360007320771-Set-and-manage-disappearing-messages). YouFree applies a common deadline to both sides.
