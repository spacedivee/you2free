import { expect, test } from "vitest";
import {
  add,
  at,
  coverage,
  type Entry,
  midnight,
  type RecordItem,
  resolveCalendar,
  update,
  validate,
  wall,
} from "../../shared/calendar";

const zone = "America/Toronto";
const start = "2027-01-18";
const e: Entry = {
  title: "Study",
  notes: "",
  location: "",
  zone,
  start,
  end: start,
  from: "09:00",
  to: "10:00",
  rule: null,
  category: "academic.study",
  status: "Busy",
  startFold: "ask",
  endFold: "ask",
};
const weekly = { freq: "weekly", interval: 1, weekdays: [1, 3], count: null, until: null } as const;
const record = (base: Entry): RecordItem => ({ id: "a", version: 1, base, exceptions: {} });
function windowFor(base: Entry, first = start, n = 31) {
  return resolveCalendar([record(base)], { start: first, end: add(first, n), zone }, 1).slots.map(
    (s) => s.key,
  );
}
test("gap, fold, leap, non-hour zones and exclusive ends", () => {
  expect(() => wall("2027-03-14", "02:30", zone, "ask")).toThrow("does not exist");
  expect(() => wall("2027-11-07", "01:30", zone, "ask")).toThrow("twice");
  expect(
    wall("2027-11-07", "01:30", zone, "later") - wall("2027-11-07", "01:30", zone, "earlier"),
  ).toBe(3600000);
  for (const [d, h] of [
    ["2027-03-14", 23],
    ["2027-11-07", 25],
  ] as const)
    expect(midnight(add(d, 1), zone) - midnight(d, zone)).toBe(h * 3600000);
  expect(new Date(wall(start, "09:00", "Asia/Kathmandu", "ask")).toISOString()).toContain("03:15");
  expect(add("2028-02-28", 1)).toBe("2028-02-29");
  expect(() => validate({ ...e, to: "08:00" })).toThrow();
  expect(
    windowFor({ ...e, from: "23:00", to: "01:00", end: add(start, 1) }, add(start, 1), 1),
  ).toEqual([start]);
  expect(windowFor({ ...e, to: "00:00", end: add(start, 1) }, add(start, 1), 1)).toEqual([]);
});
test("weekday anchors and monthly skips", () => {
  const base = { ...e, rule: { ...weekly, weekdays: [1, 3], until: "2027-01-27" } };
  expect(windowFor(base)).toEqual([0, 2, 7, 9].map((n) => add(start, n)));
  expect(windowFor({ ...e, rule: { ...weekly, weekdays: [1, 3], interval: 2 } })).toEqual(
    [0, 2, 14, 16, 28, 30].map((n) => add(start, n)),
  );
  const m: Entry = {
    ...at(e, "2027-01-31"),
    rule: { ...weekly, freq: "monthly", weekdays: [], count: 4 },
  };
  expect(
    ["01", "03", "05", "07", "08"].flatMap((x) => windowFor(m, "2027-" + x + "-01", 31)),
  ).toEqual(["01", "03", "05", "07"].map((x) => "2027-" + x + "-31"));
  expect(windowFor({ ...e, rule: { ...weekly, weekdays: [1] } }, "2150-01-01", 7)).toHaveLength(1);
});
test("moved exceptions, cancellation, restoration and stale versions", () => {
  const base: Entry = { ...e, rule: { ...weekly, freq: "daily", weekdays: [], count: 3 } };
  const key = add(start, 1),
    r = { start, end: add(start, 6), zone };
  const c = { id: "a", version: 1, key, action: "remove", value: null } as const;
  const cancelled = update(record(base), c);
  if (!cancelled) throw Error();
  expect(resolveCalendar([cancelled], r, 2).slots.map((x) => x.key)).toEqual([
    start,
    add(start, 2),
  ]);
  expect(() => update(cancelled, c)).toThrow();
  expect(() =>
    update(cancelled, { ...c, action: "save", key: null, value: e, version: 2 }),
  ).toThrow();
  const moved = update(cancelled, { ...c, action: "save", value: at(e, "2027-04-11"), version: 2 });
  if (!moved) throw Error();
  expect(resolveCalendar([moved], r, 3).slots).toHaveLength(2);
  expect(
    resolveCalendar([moved], { start: "2027-04-10", end: "2027-04-12", zone }, 3).slots[0].key,
  ).toBe(key);
  expect(update(moved, { ...c, action: "restore", version: 3 })?.exceptions).toEqual({});
});
test("busy wins over tentative, no false gaps, order independent", () => {
  const slots = (
    [
      ["Tentative", 1, 6],
      ["Busy", 2, 4],
      ["Busy", 4, 5],
      ["Free", 0, 9],
    ] as const
  ).map(([status, start, end]) => ({ start, end, item: { ...e, status }, id: "a", key: "x" }));
  const bounds = { start: 0, end: 7 };
  const a = coverage(slots, bounds);
  expect(coverage(slots.reverse(), bounds)).toEqual(a);
  expect(a.map((s) => [s.status, s.end - s.start])).toEqual([
    ["Free", 1],
    ["Tentative", 1],
    ["Busy", 3],
    ["Tentative", 1],
    ["Free", 1],
  ]);
});
test("preserves wall hours across DST and flags invalid generated slots", () => {
  const base: Entry = { ...at(e, "2027-03-07"), rule: { ...weekly, weekdays: [7] } };
  const r = { start: base.start, end: "2027-03-22", zone };
  expect(
    resolveCalendar([record(base)], r, 1).slots.map((s) => new Date(s.start).getUTCHours()),
  ).toEqual([14, 13, 13]);
  expect(resolveCalendar([record({ ...base, from: "02:30" })], r, 1).availability).toBeNull();
  expect(() => resolveCalendar([], { ...r, end: "2027-08-01" }, 1)).toThrow();
});
