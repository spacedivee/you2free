# Phase 9 · Shared events in the guest preview

Start on Find Time, choose Maya Roy, check availability, preview a time and enter a title. Create & invite adds a letter to Maya’s demo inbox. In Events, switch Viewing as to Maya Roy, choose Maybe and open the calendar. Switch back to Alex Chen to edit the location, remove guests or cancel. You can also use New event or Plan manually without a comparison. Use fictional places and names.

## Preview policies

One timed event, up to 24 hours, with an end in the future. The preview stores up to 50 events per simulation. Requests are capped at 16 KiB and 24 guest IDs. There are only five other fictional people. A group shortcut checks current friends and populates the explicit guest list. New invitations require an accepted friendship independently of availability sharing. Existing invitations survive an ordinary unfriend. Host–guest blocks revoke access. A block between guests conservatively removes both from that shared event. Guests see their own responses and the host only.

Time or place changes require host confirmation and make prior Accepted and Maybe responses tentative until reconfirmed. Title and description changes preserve replies. Reinviting starts a new pending generation. Cancellation ends responses and calendar coverage. No response asserts attendance. Host and accepted entries are busy, Maybe and stale positives are tentative. Pending and declined invitations do not reserve time. Conflicts are advisory.

## Storage and delivery

Hosted staging is a single browser-memory simulation. Reload or exit clears it. Local Wrangler uses the existing private preview_social snapshot in D1. Optional event fields allow older snapshots to open. No production migration. The server derives the role from the guest snapshot. The snapshot revision guards all commands, including role changes. A single conditional write commits the event, participants, notices and latest operation digest together. A replay of the most recent identical operation returns the current projection. Older revisions fail closed. Calendar reads include the same snapshot in a D1 batch. Find Time rechecks its revision. No independent event copies are written to calendars.

Event invitations, edits, responses and cancellations use reference-only demo notices with the existing 30-item and 30-day limits. RSVP remains available independently of inbox dismissal. Optional reminders are calculated on Events reads for the host and confirmed guests who opted in before the 24-hour threshold. No background delivery, email, push or messaging. Hosted sessions do not survive a reload.

## Verification and release gates

Run npm run verify. Tests cover role privacy, duplicate guests, atomic rejection, block and revoke, generation, material changes, late replies, reminders, calendar navigation, narrow widths, local persistence, operation replay and concurrent local edits. Production still requires real accounts and account recovery, normalized shared storage and durable receipts, independent-device and failure testing, private notification preferences, scheduled delivery, cost and latency measurements, safety review and manual accessibility checks. This preview does not authorize a beta.

References include [Google Calendar event responses](https://developers.google.com/workspace/calendar/api/v3/reference/events), [iCalendar event and participation semantics](https://www.rfc-editor.org/rfc/rfc5545), and [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/).
