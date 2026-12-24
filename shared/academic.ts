import { z } from "zod";
import {
  add,
  date,
  days,
  type Entry,
  midnight,
  type RecordItem,
  today,
  type WindowRange,
  wall,
} from "./calendar";
import { campus, catalogRevision } from "./catalog";

const id = z.uuid(),
  day = z.iso.date().refine((d) => d >= "1901-01-01" && d < "2200-01-01");
const clock = z.iso.time({ precision: -1 });
const shift = z.strictObject({
  date: day,
  from: clock,
  to: clock,
  room: z.string().trim().max(80),
});
export const meeting = z.strictObject({
  id,
  kind: z.enum(["Lecture", "Lab", "Tutorial", "Other"]),
  weekday: z.int().min(1).max(7),
  from: clock,
  to: clock,
  location: z.enum(["Campus", "Online", "Off campus", "Unknown"]),
  room: z.string().trim().max(80),
  interval: z.union([z.literal(1), z.literal(2)]),
  start: day,
  end: day,
  changes: z.record(day, shift.nullable()).refine((x) => Object.keys(x).length <= 50),
});
export const course = z.strictObject({
  id,
  title: z.string().trim().min(1).max(100),
  code: z.string().trim().max(32),
  section: z.string().trim().max(24),
  meetings: z.array(meeting).min(1).max(8),
});
export const semester = z.strictObject({
  id,
  campus: z.string().refine((v) => !!campus(v)),
  season: z.enum(["Winter", "Summer", "Fall"]),
  start: day,
  end: day,
  confirmed: z.boolean(),
  successor: id.nullable(),
  courses: z.array(course).max(16),
  adjustments: z.record(day, z.int().min(0).max(7)).refine((x) => Object.keys(x).length <= 90),
});
export const academic = z.strictObject({
  version: z.int().nonnegative(),
  catalog: z.literal(catalogRevision),
  terms: z.array(semester).max(10),
});
export type Academic = z.infer<typeof academic>;
export type Term = z.infer<typeof semester>;
export type Course = z.infer<typeof course>;
export type Meeting = z.infer<typeof meeting>;
export const emptyAcademic = (): Academic => ({ version: 0, catalog: catalogRevision, terms: [] });
export const termName = (t: Term) => t.season + " " + t.start.slice(0, 4);
export const termKey = (t: Term) => t.start.slice(0, 4) + "-" + t.season.toUpperCase();
export const zoneOf = (t: Term) => campus(t.campus)?.zone ?? "America/Toronto";
export const roomKey = (m: Meeting) =>
  m.location === "Campus" && m.room.trim()
    ? m.room
        .trim()
        .normalize("NFC")
        .replace(/[‐‑‒–—−]/g, "-")
        .toUpperCase()
    : null;
export function stateOf(t: Term, now = today(zoneOf(t))) {
  if (!t.confirmed) return "Draft";
  if (t.successor) return "Retiring";
  return now < t.start ? "Planned" : now >= t.end ? "Ended" : "Active";
}
export function rollover(t: Term, next: Term, now = today(zoneOf(next))) {
  if (
    !t.confirmed ||
    !next.confirmed ||
    next.start > now ||
    t.end > next.start ||
    t.id === next.id ||
    next.successor ||
    next.end <= now
  )
    throw Error("Choose an active successor after the earlier term ends.");
  return {
    classes: t.courses.length,
    meetings: t.courses.flatMap((c) => c.meetings).length,
    deadline: midnight(add(next.start, 7), zoneOf(next)),
    mode: "dry-run" as const,
  };
}
export function anchor(m: Meeting) {
  return add(m.start, (m.weekday - date(m.start).dayOfWeek + 7) % 7);
}
const fits = (d: string, m: Meeting) => d >= m.start && d < m.end;
function eligible(m: Meeting, d: string, weekday: number) {
  const a = anchor(m);
  return (
    fits(d, m) &&
    weekday === m.weekday &&
    Math.floor((days(a, d) + m.weekday - 1) / 7) % m.interval === 0
  );
}
export function occurs(t: Term, m: Meeting, d: string) {
  return eligible(m, d, t.adjustments[d] ?? date(d).dayOfWeek);
}
export function validateTerm(t: Term) {
  if (!semester.safeParse(t).success)
    throw Error("Check the school, dates, class name and meeting times.");
  if (t.start >= t.end || days(t.start, t.end) > 250)
    throw Error("Choose a teaching window of 1–250 days.");
  if (Object.keys(t.adjustments).some((d) => d < t.start || d >= t.end))
    throw Error("School day changes must be inside the term.");
  for (const c of t.courses) {
    const signatures = new Set<string>();
    for (const m of c.meetings) {
      if (
        m.start < t.start ||
        m.end > t.end ||
        m.start >= m.end ||
        anchor(m) >= m.end ||
        m.from >= m.to
      )
        throw Error("Each meeting must occur within the term and end after it starts.");
      const sig = [m.weekday, m.from, m.to, m.start, m.end, m.interval].join(":");
      if (signatures.has(sig)) throw Error("This meeting is already listed for the class.");
      signatures.add(sig);
      for (const [d, override] of Object.entries(m.changes)) {
        if (!occurs(t, m, d))
          throw Error("Restore the exception on " + d + " before changing this pattern.");
        if (override) {
          if (!fits(override.date, m) || override.from >= override.to)
            throw Error("Reschedule within the meeting dates and check both times.");
          for (const time of [override.from, override.to])
            wall(override.date, time, zoneOf(t), "ask");
        }
      }
    }
  }
}
export function transition(old: Academic, input: Academic, now = Date.now()): Academic {
  old = academic.parse(old);
  const next = academic.parse(input);
  if (old.version !== next.version) throw Error("Schedule changed. Refresh before saving.");
  const ids = new Set<string>();
  const changed = next.terms.filter(
    (t) => JSON.stringify(t) !== JSON.stringify(old.terms.find((x) => x.id === t.id)),
  );
  if (changed.length > 1) throw Error("Save one semester at a time.");
  for (const t of next.terms) {
    validateTerm(t);
    for (const key of [t.id, ...t.courses.flatMap((c) => [c.id, ...c.meetings.map((m) => m.id)])]) {
      if (ids.has(key)) throw Error("Duplicate schedule identity.");
      ids.add(key);
    }
    const prev = old.terms.find((x) => x.id === t.id);
    if (
      prev &&
      (prev.campus !== t.campus ||
        prev.season !== t.season ||
        prev.start !== t.start ||
        prev.end !== t.end)
    )
      throw Error("Create another semester for new dates or a different campus.");
    if (!prev && t.confirmed) throw Error("Create a draft first.");
    if (prev?.confirmed && !t.confirmed && now >= midnight(t.start, zoneOf(t)))
      throw Error("This semester has started.");
    if (prev?.successor && JSON.stringify(prev) !== JSON.stringify(t))
      throw Error("Retiring semesters are read only.");
    if (t.successor && !prev?.successor) {
      const successor = old.terms.find((x) => x.id === t.successor);
      if (!prev || !successor || JSON.stringify({ ...t, successor: null }) !== JSON.stringify(prev))
        throw Error("Review the previous semester first.");
      rollover(
        t,
        successor,
        new Intl.DateTimeFormat("sv-SE", { timeZone: zoneOf(successor) }).format(now),
      );
    }
  }
  for (const t of old.terms)
    if (!next.terms.some((x) => x.id === t.id)) throw Error("Removing semesters is disabled.");
  if (JSON.stringify(next).length > 100000) throw Error("Preview storage limit reached.");
  return { ...next, version: old.version + 1 };
}
// These are virtual Phase 5 records. No generated class is written to the personal event table.
export function projectAcademic(a: Academic, r: WindowRange): RecordItem[] {
  const records: RecordItem[] = [];
  for (const t of a.terms) {
    if (!t.confirmed || t.successor || t.start >= add(r.end, 3) || t.end <= add(r.start, -3))
      continue;
    for (const c of t.courses)
      for (const m of c.meetings) {
        const start = anchor(m);
        const base: Entry = {
          title: c.title,
          notes: [c.code, c.section, m.kind].filter(Boolean).join(" · "),
          category: m.kind === "Lab" ? "academic.lab" : "academic.class",
          status: "Busy",
          location: m.location === "Campus" ? m.room : m.location,
          from: m.from,
          to: m.to,
          zone: zoneOf(t),
          start,
          end: start,
          startFold: "earlier",
          endFold: "earlier",
          rule: {
            freq: "weekly",
            weekdays: [m.weekday],
            interval: m.interval,
            until: add(m.end, -1),
            count: null,
          },
        };
        const exceptions: RecordItem["exceptions"] = {};
        for (const [d, sub] of Object.entries(t.adjustments)) {
          if (!fits(d, m)) continue;
          if (eligible(m, d, sub)) exceptions[d] = {};
          else if (eligible(m, d, date(d).dayOfWeek)) exceptions[d] = null;
        }
        for (const [key, x] of Object.entries(m.changes)) {
          exceptions[key] = x
            ? {
                start: x.date,
                end: x.date,
                from: x.from,
                to: x.to,
                location: x.room || base.location,
              }
            : null;
        }
        records.push({ id: "class:" + m.id, base, version: a.version, exceptions });
      }
  }
  return records;
}
export function evidence(t: Term, m: Meeting, consent: boolean, now: string) {
  const site = campus(t.campus),
    room = roomKey(m);
  if (!consent || !site || !room || stateOf(t, now) !== "Active" || !fits(now, m)) return null;
  return {
    school: site.school,
    campus: site.id,
    term: termKey(t),
    room,
    normalizer: 1,
    weekday: m.weekday,
    from: m.from,
    to: m.to,
    interval: m.interval,
    anchor: anchor(m),
    start: m.start,
    end: m.end,
  };
}
