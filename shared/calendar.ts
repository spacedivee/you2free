import { Temporal as T } from "@js-temporal/polyfill";
import { z } from "zod";
export const date = (s: string) => T.PlainDate.from(s);
export const add = (s: string, n: number) => date(s).add({ days: n }).toString();
export const days = (a: string, b: string) => date(a).until(date(b)).days;
export const today = (zone: string) => T.Now.plainDateISO(zone).toString();
export const inZone = (ms: number, zone: string) =>
  T.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone);
export const midnight = (s: string, zone: string) =>
  date(s).toZonedDateTime(zone).epochMilliseconds;
export const categories = [
  "academic.class",
  "academic.study",
  "academic.lab",
  "academic.other",
  "social.hangout",
  "social.party",
  "social.meal",
  "social.activity",
  "social.other",
  "personal.appointment",
  "personal.work",
  "personal.exercise",
  "personal.family",
  "personal.travel",
  "personal.other",
] as const;
const day = z.iso
  .date()
  .min(10)
  .refine((s) => s >= "1900-01-01" && s <= "2200-12-31");
const zone = z
  .string()
  .max(80)
  .refine((s) => {
    try {
      return (
        /^(UTC|[A-Za-z_]+\/[A-Za-z_0-9+\-/]+)$/.test(s) &&
        !!new Intl.DateTimeFormat("en", { timeZone: s })
      );
    } catch {
      return false;
    }
  });
const fold = z.enum(["ask", "earlier", "later"]);
const clock = z.iso.time({ precision: -1 });
const rule = z.strictObject({
  freq: z.enum(["daily", "weekly", "monthly"]),
  interval: z.int().min(1).max(52),
  weekdays: z.array(z.int().min(1).max(7)).max(7),
  until: day.nullable(),
  count: z.int().positive().max(1000).nullable(),
});
export const event = z.strictObject({
  title: z.string().trim().min(1).max(120),
  location: z.string().trim().max(200),
  notes: z.string().trim().max(2000),
  category: z.enum(categories),
  status: z.enum(["Busy", "Tentative", "Free"]),
  zone,
  start: day,
  end: day,
  from: clock.nullable(),
  to: clock.nullable(),
  startFold: fold,
  endFold: fold,
  rule: rule.nullable(),
});
export type Entry = z.infer<typeof event>;
export type RecordItem = {
  id: string;
  version: number;
  base: Entry;
  exceptions: Record<string, Partial<Entry> | null>;
};
export type Slot = { id: string; key: string; item: Entry; start: number; end: number };
export const change = z.strictObject({
  id: z.uuid(),
  version: z.int().nonnegative(),
  key: day.nullable(),
  action: z.enum(["save", "remove", "restore"]),
  value: event.nullable(),
});
export type Change = z.infer<typeof change>;
export const range = z
  .strictObject({ start: day, end: day, zone })
  .refine((r) => r.start < r.end && days(r.start, r.end) <= 62);
export type WindowRange = z.infer<typeof range>;
export function wall(d: string, time: string, zone: string, choice: Entry["startFold"]) {
  const p = date(d).toPlainDateTime(time);
  try {
    return p.toZonedDateTime(zone, { disambiguation: "reject" }).epochMilliseconds;
  } catch {
    const early = p.toZonedDateTime(zone, { disambiguation: "earlier" });
    if (!early.toPlainDateTime().equals(p))
      throw Error("This time does not exist on " + d + ". Choose another time.");
    if (choice === "ask")
      throw Error("This clock time occurs twice. Choose the earlier or later time.");
    return (choice === "earlier" ? early : p.toZonedDateTime(zone, { disambiguation: "later" }))
      .epochMilliseconds;
  }
}
function project(e: Entry) {
  const start = e.from ? wall(e.start, e.from, e.zone, e.startFold) : midnight(e.start, e.zone);
  const end = e.to ? wall(e.end, e.to, e.zone, e.endFold) : midnight(e.end, e.zone);
  if (end <= start) throw Error("End must be after start.");
  return { start, end };
}
export function validate(e: Entry) {
  if (!event.safeParse(e).success) throw Error("Check the title, dates, times and repeat options.");
  if (
    (e.from === null) !== (e.to === null) ||
    days(e.start, e.end) < 0 ||
    days(e.start, e.end) > 31
  )
    throw Error("Use a span of up to 31 days.");
  const r = e.rule;
  if (r) {
    if (r.until && (r.count || r.until < e.start)) throw Error("Check the repeat end date.");
    if (r.freq === "weekly" ? !r.weekdays.includes(date(e.start).dayOfWeek) : r.weekdays.length > 0)
      throw Error("Include the starting weekday.");
  }
  project(e);
}
export function at(e: Entry, key: string): Entry {
  const original = key === e.start;
  return {
    ...e,
    start: key,
    end: add(key, days(e.start, e.end)),
    rule: null,
    startFold: original ? e.startFold : "earlier",
    endFold: original ? e.endFold : "earlier",
  };
}
// Seek uncounted rules to the visible period. Counted rules count valid slots before exceptions.
function* bases(
  e: Entry,
  lo: string,
  hi: string,
  budget: { left: number },
  warn: (s: string) => void,
  resolve = project,
) {
  const r = e.rule,
    a = date(e.start);
  if (!r) {
    if (e.start >= lo && e.start < hi) yield e.start;
    return;
  }
  const weekly = r.freq === "weekly",
    monthly = r.freq === "monthly";
  const first = weekly ? a.subtract({ days: a.dayOfWeek - 1 }) : a;
  const step = r.interval * (weekly ? 7 : 1);
  const distance = monthly
    ? first.until(date(lo), { largestUnit: "months" }).months
    : first.until(date(lo)).days;
  let count = 0;
  for (let n = r.count ? 0 : Math.max(0, Math.floor(distance / step) - 1); ; n++) {
    if (--budget.left < 0) throw Error("Range too dense. Try fewer days.");
    const cursor = first.add(monthly ? { months: n * step } : { days: n * step });
    if (cursor.toString() >= hi || (r.until && cursor.toString() > r.until)) return;
    if (monthly && cursor.day !== a.day) continue;
    for (const offset of weekly ? [...new Set(r.weekdays)].sort().map((x) => x - 1) : [0]) {
      const key = cursor.add({ days: offset }).toString();
      if (key < e.start) continue;
      if (key >= hi || (r.until && key > r.until)) return;
      if (key < lo && !r.count) continue;
      try {
        resolve(at(e, key));
      } catch {
        if (key >= lo) warn(key);
        continue;
      }
      if (key >= lo) yield key;
      if (++count === r.count) return;
    }
  }
}
function member(e: Entry, key: string) {
  return !!e.rule && !bases(e, key, add(key, 1), { left: 2000 }, () => {}).next().done;
}
export function update(old: RecordItem | undefined, c: Change): RecordItem | null {
  if ((old?.version ?? 0) !== c.version) throw Error("Stale version");
  if ((c.action === "save") !== !!c.value) throw Error("Invalid change");
  if (c.value) validate(c.value);
  const version = c.version + 1;
  if (!c.key) {
    if (c.action === "remove" && old) return null;
    if (!c.value) throw Error("Missing event");
    const exceptions = old?.exceptions ?? {};
    for (const [key, patch] of Object.entries(exceptions)) {
      if (
        !old ||
        old.base.from !== c.value.from ||
        old.base.zone !== c.value.zone ||
        !member(c.value, key)
      )
        throw Error("Restore affected exceptions before changing the series.");
      if (patch) validate({ ...at(c.value, key), ...patch });
    }
    return { id: c.id, version, base: c.value, exceptions };
  }
  if (!old || !member(old.base, c.key) || c.value?.rule) throw Error("Invalid occurrence");
  const exceptions = { ...old.exceptions };
  if (c.action === "restore") delete exceptions[c.key];
  else if (!c.value) exceptions[c.key] = null;
  else {
    const base = at(old.base, c.key);
    const patch: Partial<Entry> = {};
    if (c.value.title !== base.title) patch.title = c.value.title;
    if (c.value.notes !== base.notes) patch.notes = c.value.notes;
    if (c.value.location !== base.location) patch.location = c.value.location;
    if (c.value.category !== base.category) patch.category = c.value.category;
    if (c.value.status !== base.status) patch.status = c.value.status;
    const { start, end, zone, from, to, startFold, endFold } = c.value;
    if (
      start !== base.start ||
      end !== base.end ||
      zone !== base.zone ||
      from !== base.from ||
      to !== base.to ||
      startFold !== base.startFold ||
      endFold !== base.endFold
    )
      Object.assign(patch, { start, end, zone, from, to, startFold, endFold });
    exceptions[c.key] = patch;
  }
  if (Object.keys(exceptions).length > 60)
    throw Error("This preview allows 60 exceptions per series.");
  return { ...old, exceptions, version };
}
export type Span = { start: number; end: number };
export const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
export function coverage(slots: Slot[], bounds: Span) {
  const points = new Map<number, [number, number]>([
    [bounds.start, [0, 0]],
    [bounds.end, [0, 0]],
  ]);
  for (const s of slots) {
    if (!overlaps(s, bounds) || s.item.status === "Free") continue;
    for (const [t, n] of [
      [Math.max(bounds.start, s.start), 1],
      [Math.min(bounds.end, s.end), -1],
    ]) {
      const v = points.get(t) ?? [0, 0];
      v[s.item.status === "Busy" ? 0 : 1] += n;
      points.set(t, v);
    }
  }
  const result: (Span & { status: Entry["status"] })[] = [];
  let busy = 0,
    maybe = 0,
    start = bounds.start;
  for (const [end, [b, m]] of [...points].sort(([a], [b]) => a - b)) {
    const status = busy ? "Busy" : maybe ? "Tentative" : "Free";
    const last = result.at(-1);
    if (last?.status === status) last.end = end;
    else if (start < end) result.push({ start, end, status });
    busy += b;
    maybe += m;
    start = end;
  }
  return result;
}
export function resolveCalendar(records: RecordItem[], r: WindowRange, revision: number) {
  range.parse(r);
  const bounds = { start: midnight(r.start, r.zone), end: midnight(r.end, r.zone) };
  const slots: Slot[] = [],
    warnings: string[] = [],
    budget = { left: 6000 };
  // Reuse identical wall-time projections only within this resolution.
  const spans = new Map<string, Span>();
  const cached = (e: Entry) => {
    const key = [e.zone, e.start, e.from, e.startFold, e.end, e.to, e.endFold].join("|");
    const known = spans.get(key);
    if (known) return known;
    const result = project(e);
    spans.set(key, result);
    return result;
  };
  const upper = add(r.end, 3);
  for (const { id, base, exceptions } of records) {
    const include = (item: Entry, key: string) => {
      const span = cached(item);
      if (overlaps(span, bounds) || (!item.from && item.start < r.end && item.end > r.start))
        slots.push({ id, key, item, ...span });
      if (slots.length > 1200) throw Error("Too many events");
    };
    for (const key of bases(
      base,
      add(r.start, -days(base.start, base.end) - 3),
      upper,
      budget,
      (k) => warnings.push(k),
      cached,
    )) {
      if (!(key in exceptions)) include(at(base, key), key);
    }
    for (const [key, patch] of Object.entries(exceptions))
      if (patch) include({ ...at(base, key), ...patch }, key);
  }
  slots.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id) || a.key.localeCompare(b.key));
  return {
    revision,
    slots,
    warnings,
    availability: warnings.length ? null : coverage(slots, bounds),
    records,
  };
}
export type Schedule = ReturnType<typeof resolveCalendar>;
