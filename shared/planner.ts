import { z } from "zod";
import {
  add,
  date,
  days,
  type Entry,
  inZone,
  midnight,
  range,
  resolveCalendar,
  type Span,
  type WindowRange,
  wall,
} from "./calendar";
import { cast, type Demo, granted, selectable } from "./social";

const time = z.iso.time({ precision: -1 });
const hours = z.strictObject({ from: time, to: time }).refine((h) => h.from < h.to);
export const comparison = z
  .strictObject({
    schemaVersion: z.literal(1),
    revision: z.int().nonnegative(),
    range,
    selection: z.union([
      z.strictObject({ participantIds: z.array(z.string().max(40)).min(1).max(11) }),
      z.strictObject({ groupId: z.uuid() }),
    ]),
    duration: z.int().min(15).max(720),
    mode: z.enum(["strict", "flexible"]),
    hours: hours.nullable(),
    weekdays: z.array(z.int().min(1).max(7)).min(1).max(7),
  })
  .refine((x) => days(x.range.start, x.range.end) <= 31);
export type Comparison = z.infer<typeof comparison>;
const interval = z.strictObject({ start: z.int(), end: z.int() });
const status = z.enum(["Free", "Tentative", "Busy"]);
export type Partition = (Span & { status: z.infer<typeof status> })[];
export const report = z.strictObject({
  schemaVersion: z.literal(1),
  checkedAt: z.int(),
  complete: z.boolean(),
  range,
  mode: comparison.shape.mode,
  duration: z.int(),
  ids: z.array(z.string()),
  windows: z.array(interval),
  limited: z.boolean(),
  slots: z.array(interval.extend({ states: z.array(status) })),
});
export type Report = z.infer<typeof report>;
export type Draft = {
  schemaVersion: 1;
  source: "manual" | "find-time";
  participantIds: string[];
  start: number | null;
  end: number | null;
  zone: string;
  title: string;
  description: string;
  place: string;
  comparisonCheckedAt: number | null;
};
export function authorize(s: Demo, q: Comparison) {
  if (s.revision !== q.revision || !s.profiles[s.actor]?.active) return null;
  const permitted = new Set(
    (s.people ?? cast).filter((p) => granted(s, p.id, s.actor)).map((p) => p.id),
  );
  const selection = q.selection;
  if ("groupId" in selection) {
    const g = s.groups.find((x) => x.id === selection.groupId);
    if (!g || g.members.length < 2 || g.members.length > 12) return null;
    const ids = selectable(s, g.id, permitted);
    return ids.length === g.members.length - 1 ? ids.sort() : null;
  }
  const ids = [...new Set(selection.participantIds)].sort();
  return ids.every((id) => permitted.has(id)) ? ids : null;
}
export function intersect(a: Span[], b: Span[]) {
  const spans: Span[] = [];
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const start = Math.max(a[i].start, b[j].start),
      end = Math.min(a[i].end, b[j].end);
    if (start < end) spans.push({ start, end });
    if (a[i].end < b[j].end) i++;
    else j++;
  }
  return spans;
}
function append(list: Span[], s: Span) {
  const last = list.at(-1);
  if (last?.end === s.start) last.end = s.end;
  else list.push({ start: s.start, end: s.end });
}
export function allowedHours(q: Comparison, now: number) {
  const result: Span[] = [];
  const { start, end, zone } = q.range;
  for (let d = start; d < end; d = add(d, 1)) {
    if (!q.weekdays.includes(date(d).dayOfWeek)) continue;
    const a = q.hours ? wall(d, q.hours.from, zone, "ask") : midnight(d, zone);
    const b = q.hours ? wall(d, q.hours.to, zone, "ask") : midnight(add(d, 1), zone);
    const lower = Math.max(a, Math.ceil(now / 60000) * 60000);
    if (lower < b) append(result, { start: lower, end: b });
  }
  return result;
}
function runs(parts: Partition, flex: boolean) {
  const result: Span[] = [];
  for (const p of parts)
    if (p.status === "Free" || (flex && p.status === "Tentative")) append(result, p);
  return result;
}
// Closed start domains [start,end-duration] become half-open integer ranges.
// Each bit belongs to the same person for the entire candidate duration.
export function sweep(people: Partition[], allowed: Span[], duration: number, flexible: boolean) {
  if (!people.length || people.length > 12 || duration <= 0) throw Error("Invalid comparison");
  let windows = allowed;
  const changes = new Map<number, [number, number]>();
  for (const [index, person] of people.entries()) {
    const strict = runs(person, false);
    windows = intersect(windows, strict);
    for (const kind of [0, 1] as const) {
      const periods = kind ? runs(person, true) : strict;
      for (const { start, end } of intersect(allowed, periods)) {
        if (end - start < duration) continue;
        for (const t of [start, end - duration + 1]) {
          const change = changes.get(t) ?? [0, 0];
          change[kind] ^= 1 << index;
          changes.set(t, change);
        }
      }
    }
  }
  let free = 0,
    possible = 0;
  const candidates = [];
  for (const [start, [a, b]] of [...changes].sort(([x], [y]) => x - y)) {
    free ^= a;
    possible ^= b;
    if (!((flexible ? possible : free) & 1)) continue;
    // Loss-only transitions cannot outrank their earlier, strictly better window.
    if (!(a & free) && !(b & possible)) continue;
    const states = people.map((_, i) =>
      free & (1 << i)
        ? ("Free" as const)
        : possible & (1 << i)
          ? ("Tentative" as const)
          : ("Busy" as const),
    );
    const confirmed = states.filter((x) => x === "Free").length;
    const tentative = states.filter((x) => x === "Tentative").length;

    candidates.push({ start, end: start + duration, states, confirmed, tentative });
  }
  candidates.sort(
    (a, b) =>
      b.confirmed - a.confirmed || (flexible ? b.tentative - a.tentative : 0) || a.start - b.start,
  );
  return { windows: windows.filter((s) => s.end - s.start >= duration), candidates };
}
export function completePartition(parts: Partition | null, bounds: Span): parts is Partition {
  if (!parts?.length || parts.length > 4001) return false;
  let cursor = bounds.start;
  for (const p of parts) {
    if (
      p.start !== cursor ||
      p.end <= cursor ||
      !Number.isSafeInteger(p.end) ||
      !status.safeParse(p.status).success
    )
      return false;
    cursor = p.end;
  }
  return cursor === bounds.end;
}
export function recommend(
  q: Comparison,
  ids: string[] | null,
  parts: (Partition | null)[],
  now: number,
): Report {
  const base = {
    schemaVersion: 1 as const,
    checkedAt: now,
    range: q.range,
    duration: q.duration,
    mode: q.mode,
  };
  const bounds = {
    start: midnight(q.range.start, q.range.zone),
    end: midnight(q.range.end, q.range.zone),
  };
  if (
    !ids?.length ||
    parts.length !== ids.length + 1 ||
    !parts.every((p) => completePartition(p, bounds)) ||
    parts.reduce((n, p) => n + p.length, 0) > 24000
  )
    return { ...base, ids: [], complete: false, limited: false, slots: [], windows: [] };
  const { candidates, windows } = sweep(
    parts,
    allowedHours(q, now),
    q.duration * 60000,
    q.mode === "flexible",
  );
  const slots: Report["slots"] = [];
  const perDay = new Map<string, number>();
  for (const { start, end, states } of candidates) {
    const d = inZone(start, q.range.zone).toPlainDate().toString();
    const n = perDay.get(d) ?? 0;
    if (n >= 3) continue;
    perDay.set(d, n + 1);
    slots.push({ start, end, states });
    if (slots.length === 20) break;
  }
  return {
    ...base,
    ids,
    complete: true,
    limited: candidates.length > slots.length || windows.length > 60,
    slots,
    windows: windows.slice(0, 60),
  };
}
// Fictional calendars use the same wall-clock resolver as the organizer.
export function fictional(
  id: string,
  r: WindowRange,
  extra: import("./calendar").RecordItem[] = [],
) {
  const times =
    id === "p2"
      ? [
          ["10:30", "11:30"],
          ["14:00", "15:00"],
        ]
      : id === "p3"
        ? [
            ["09:30", "10:30"],
            ["11:30", "12:00"],
          ]
        : [
            ["09:00", "10:00"],
            ["12:30", "13:30"],
          ];
  const records = times.map(([from, to], i) => {
    const base: Entry = {
      start: r.start,
      end: r.start,
      from,
      to,
      zone: "America/Toronto",
      startFold: "earlier",
      endFold: "earlier",
      status: i === 1 && id !== "p2" ? "Tentative" : "Busy",
      category: "personal.other",
      title: "Sample",
      location: "",
      notes: "",
      rule: { freq: "daily", weekdays: [], interval: 1, count: null, until: null },
    };
    base.start = base.end = add(r.start, -1);
    return { id: id + i, version: 1, base, exceptions: {} };
  });
  return resolveCalendar([...records, ...extra], r, 0).availability;
}
