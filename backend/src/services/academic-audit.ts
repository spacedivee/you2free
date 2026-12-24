import type { Academic } from "../../../shared/academic";
import { zoneOf } from "../../../shared/academic";
import { add, midnight } from "../../../shared/calendar";

// No storage handles or destructive mode. Bind each cursor to one owner snapshot.
type Cursor = { version: number; after: string };
export function auditRetirements(snapshot: Academic, now: number, cursor?: Cursor, limit = 4) {
  if (cursor && cursor.version !== snapshot.version)
    throw Error("Restart audit after schedule changes");
  if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw Error("Invalid page size");
  const pending = snapshot.terms
    .filter((t) => t.successor && t.id > (cursor?.after ?? ""))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const rows = pending.slice(0, limit).map((t) => {
    const successor = snapshot.terms.find((x) => x.id === t.successor);
    if (
      !t.confirmed ||
      !successor?.confirmed ||
      t.end > successor.start ||
      midnight(successor.start, zoneOf(successor)) > now
    )
      throw Error("Invalid successor");
    const deadline = midnight(add(successor.start, 7), zoneOf(successor));
    const meetings = t.courses.flatMap((c) => c.meetings);
    return {
      id: t.id,
      deadline,
      overdue: now > deadline,
      classes: t.courses.length,
      meetings: meetings.length,
      exceptions: meetings.reduce((n, m) => n + Object.keys(m.changes).length, 0),
    };
  });
  return {
    mode: "dry-run",
    deleted: 0,
    rows,
    next:
      pending.length > limit
        ? { version: snapshot.version, after: rows[rows.length - 1].id }
        : undefined,
  };
}
