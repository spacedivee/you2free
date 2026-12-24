import { expect, test } from "vitest";
import {
  emptyAcademic,
  evidence,
  type Meeting,
  projectAcademic,
  rollover,
  roomKey,
  stateOf,
  type Term,
  transition,
  validateTerm,
} from "../../shared/academic";
import { add, resolveCalendar, wall } from "../../shared/calendar";
import { campus, schools, searchSchools } from "../../shared/catalog";

const id = () => crypto.randomUUID();
const start = "2027-01-20",
  end = "2027-05-18",
  zone = "America/Toronto";
function fixture(): Term {
  const meeting: Meeting = {
    id: id(),
    kind: "Lecture",
    weekday: 4,
    from: "10:00",
    to: "11:30",
    location: "Campus",
    room: "D-209",
    start,
    end,
    interval: 1,
    changes: {},
  };
  return {
    id: id(),
    season: "Winter",
    campus: "qc104-1",
    start,
    end,
    confirmed: true,
    successor: null,
    adjustments: { "2027-03-18": 0, "2027-03-25": 5, "2027-03-26": 0 },
    courses: [
      {
        id: id(),
        title: "Chemistry",
        code: "",
        section: "",
        meetings: [
          meeting,
          {
            ...meeting,
            id: id(),
            kind: "Lab",
            from: "13:00",
            to: "15:00",
            room: "B-101",
            weekday: 5,
            changes: {},
          },
        ],
      },
    ],
  };
}
function read(t: Term, d: string, view = zone) {
  const r = { start: d, end: add(d, 1), zone: view };
  return resolveCalendar(projectAcademic({ ...emptyAcademic(), terms: [t] }, r), r, 1);
}
test("catalog parentage, aliases, zone and stale selection", () => {
  expect(schools.length).toBe(48);
  const all = schools.flatMap((s) => s.sites);
  expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
  for (const s of schools) {
    expect(new URL(s.url).protocol).toBe("https:");
    for (const x of s.sites) {
      expect(campus(x.id)?.school).toBe(s.id);
      expect(new Intl.DateTimeFormat("en", { timeZone: x.zone })).toBeTruthy();
    }
  }
  expect(searchSchools("cegep de la gaspesie")).toHaveLength(1);
  expect(searchSchools("JAC")[0].name).toBe("John Abbott College");
  expect(searchSchools("Lennoxville")[0].sites).toHaveLength(3);
  expect(() => validateTerm({ ...fixture(), campus: "qc104-2" })).toThrow();
});
test("Dawson synthetic fixture resolves changes before availability", () => {
  const t = fixture();
  validateTerm(t);
  for (const [d, h] of [
    ["2027-03-11", 15],
    ["2027-03-25", 17],
    ["2027-04-01", 14],
  ] as const) {
    const result = read(t, d);
    expect(result.slots).toHaveLength(1);
    expect(new Date(result.slots[0].start).getUTCHours()).toBe(h);
    expect(result.availability?.some((x) => x.status === "Busy")).toBe(true);
  }
  for (const d of ["2027-03-18", "2027-03-26", "2027-05-20"])
    expect(read(t, d).slots).toHaveLength(0);
  const slot = read(t, "2027-03-25", "Europe/Paris").slots[0];
  expect(slot.item.location).toBe("B-101");
  const lab = t.courses[0].meetings[1];
  lab.changes[slot.key] = null;
  expect(read(t, slot.key).availability?.map((x) => x.status)).toEqual(["Free"]);
  lab.changes[slot.key] = { date: "2027-04-05", from: "10:00", to: "11:00", room: "D-300" };
  expect(read(t, "2027-04-05").slots[0].key).toBe(slot.key);
  expect(read(t, slot.key).slots).toHaveLength(0);
});
test("alternate weeks, hidden drafts, end bound and invalid meetings", () => {
  const t = fixture(),
    m = t.courses[0].meetings[0];
  m.interval = 2;
  expect(read(t, "2027-01-21").slots).toHaveLength(1);
  expect(read(t, "2027-01-28").slots).toHaveLength(0);
  expect(read(t, "2027-02-04").slots).toHaveLength(1);
  expect(read({ ...t, confirmed: false }, "2027-02-04").slots).toHaveLength(0);
  m.end = "2027-02-04";
  expect(read(t, m.end).slots).toHaveLength(0);
  m.end = add(t.end, 1);
  expect(() => validateTerm(t)).toThrow();
  m.end = end;
  t.courses[0].meetings.push({ ...m, id: id() });
  expect(() => validateTerm(t)).toThrow();
});
test("room evidence is conservative and private", () => {
  const t = fixture(),
    m = t.courses[0].meetings[0];
  expect(roomKey({ ...m, room: " d‑209 " })).toBe("D-209");
  for (const room of ["D209", "D 209", "D-0209"])
    expect(roomKey({ ...m, room })).not.toBe(roomKey(m));
  expect(evidence(t, m, false, start)).toBeNull();
  expect(evidence(t, m, true, end)).toBeNull();
  expect(evidence(t, m, true, start)?.room).toBe("D-209");
  expect(evidence(t, { ...m, location: "Online" }, true, start)).toBeNull();
});
test("rollover only retires an explicit older term and deletes nothing", () => {
  const t = fixture(),
    next: Term = {
      ...fixture(),
      id: id(),
      season: "Fall",
      start: "2027-08-21",
      end: "2027-12-16",
      courses: [],
      adjustments: {},
    };
  const old = { ...emptyAcademic(), terms: [t, next] };
  const draft = { ...old, terms: [{ ...t, successor: next.id }, next] };
  expect(() => transition(old, draft, wall(start, "10:00", zone, "ask"))).toThrow();
  const result = transition(old, draft, wall(next.start, "01:00", zone, "ask"));
  expect(stateOf(result.terms[0])).toBe("Retiring");
  expect(result.terms[0].courses).toEqual(t.courses);
  expect(rollover(t, next, next.start).deadline).toBe(wall("2027-08-28", "00:00", zone, "ask"));
  expect(() => rollover(t, { ...next, start }, start)).toThrow();
  expect(() => transition(result, draft)).toThrow();
  expect(() => transition(old, { ...old, terms: [] })).toThrow();
});

import { auditRetirements } from "../../backend/src/services/academic-audit";

test("bounded audit resumes without touching records or leaking course metadata", () => {
  const next = {
    ...fixture(),
    start: "2027-08-20",
    end: "2027-12-21",
    courses: [],
    adjustments: {},
  };
  const terms = [...Array.from({ length: 5 }, () => ({ ...fixture(), successor: next.id })), next];
  const a = { ...emptyAcademic(), terms };
  const before = JSON.stringify(a);
  const now = wall("2027-09-01", "10:00", zone, "ask");
  const page = auditRetirements(a, now);
  expect(page.rows).toHaveLength(4);
  expect(page.rows.every((x) => x.overdue)).toBe(true);
  expect(page.deleted).toBe(0);
  expect(auditRetirements(a, now, page.next).rows).toHaveLength(1);
  expect(() => auditRetirements({ ...a, version: 2 }, now, page.next)).toThrow();
  expect(JSON.stringify(page)).not.toContain("Chemistry");
  expect(JSON.stringify(a)).toEqual(before);
});
