import { expect, test } from "vitest";
import { type Academic, emptyAcademic, type Meeting } from "../../shared/academic";
import { compatible } from "../../shared/matching";
import {
  applySocial,
  type Command,
  type Demo,
  demo,
  project,
  selectable,
  viewSchema,
} from "../../shared/social";

const now = 1800000000000;
const act = (s: Demo, command: Command) =>
  applySocial(s, { operation: crypto.randomUUID(), revision: s.revision, command }, now);
const view = (s: Demo) => viewSchema.parse(project(s, now));
const swap = (s: Demo, who: string) => act(s, { action: "switch", who });
test("inbox dismissal, private marking and stale watermark", () => {
  const s = demo();
  const read = act(s, { action: "read", id: "sample" });
  expect(view(read).inbox[0].read).toBe(true);
  expect(view(act(read, { action: "hide", id: "sample" })).requests).toHaveLength(1);
  expect(() => act(swap(s, "p2"), { action: "read", id: "sample" })).toThrow();
  expect(() =>
    applySocial(
      read,
      { revision: 0, operation: crypto.randomUUID(), command: { action: "readAll" } },
      now,
    ),
  ).toThrow();
});
test("crossed requests require explicit acceptance and generation", () => {
  const s = demo();
  expect(() => act(s, { action: "send", who: "p3" })).toThrow();
  expect(() => act(s, { action: "accept", who: "p3", id: "old" })).toThrow();
  expect(() => act(swap(s, "p3"), { action: "accept", who: "p1", id: "c" })).toThrow();
  const yes = act(s, { action: "accept", who: "p3", id: "c" });
  expect(view(yes).inbox).toHaveLength(0);
  expect(view(swap(yes, "p3")).inbox[0].kind).toBe("accepted");
  expect(view(s).friends).toHaveLength(1);
  const no = act(s, { action: "decline", who: "p3", id: "c" });
  expect(view(swap(no, "p3")).inbox).toHaveLength(0);
  expect(view(no).requests).toHaveLength(0);
});
test("exact lookup, block dominates friendship, no restoration", () => {
  let s = act(demo(), { action: "lookup", name: "Maya" });
  expect(view(s).found).toBeNull();
  s = act(s, { action: "lookup", name: "@Maya.r" });
  expect(view(s).found?.relation).toBe("friends");
  s = act(s, { action: "block", who: "p2" });
  expect(view(s).found).toBeNull();
  expect(view(swap(s, "p2")).friends.some((x) => x.id === "p1")).toBe(false);
  s = act(s, { action: "unblock", who: "p2" });
  expect(view(s).friends).toHaveLength(0);
});
test("opt-in and dismissal are rechecked on write and never reveal evidence", () => {
  let s = demo();
  expect(view(s).classmates).toEqual([]);
  expect(view(s).suggestions[0].reason).toBe("Mutual friends");
  s = act(s, { action: "discover", enabled: true });
  expect(view(s).classmates).toHaveLength(2);
  expect(JSON.stringify(view(s))).not.toMatch(/D-209|10:00|qc104|course-|score|2027/);
  s = act(s, { action: "dismiss", who: "p4" });
  expect(view(s).suggestions.some((p) => p.id === "p4")).toBe(false);
  s.profiles.p5.discovery = false;
  expect(view(s).classmates).toHaveLength(0);
  expect(() => act(s, { action: "send", source: "classmate", who: "p5" })).toThrow();
});
test("group invitation lifecycle, explicit transfer and blocked shared group", () => {
  let s = act(demo(), { action: "create", name: "Weekend" });
  const id = s.groups[0].id;
  s = act(s, { action: "invite", id, who: "p2" });
  expect(() => act(s, { action: "invite", id, who: "p2" })).toThrow();
  expect(view(swap(s, "p2")).groups[0].members).toHaveLength(0);
  expect(() => act(swap(s, "p3"), { action: "join", id })).toThrow();
  s = act(swap(s, "p2"), { action: "join", id });
  expect(() => act(s, { action: "archive", id })).toThrow();
  expect(selectable(s, id, new Set())).toHaveLength(0);
  expect(selectable(s, id, new Set(["p1"]))).toEqual(["p1"]);
  s = act(swap(s, "p1"), { action: "offer", id, who: "p2" });
  expect(view(s).groups[0].owner).toBe(true);
  s = act(swap(s, "p2"), { action: "take", id });
  expect(view(s).groups[0].owner).toBe(true);
  s = act(s, { action: "block", who: "p1" });
  expect(view(s).groups[0].restricted).toBe(true);
  expect(view(swap(s, "p1")).groups[0].members).toEqual([]);
  expect(selectable(s, id, new Set(["p1"]))).toEqual([]);
});
function school(patch: Partial<Meeting> = {}): Academic {
  const start = "2027-01-18",
    end = "2027-05-18";
  return {
    ...emptyAcademic(),
    terms: [
      {
        id: "t",
        season: "Winter",
        campus: "qc104-1",
        start,
        end,
        confirmed: true,
        successor: null,
        adjustments: {},
        courses: [
          {
            id: "c",
            code: "BIO",
            section: "1",
            title: "Lab",
            meetings: [
              {
                id: "m",
                room: " d‑209 ",
                location: "Campus",
                kind: "Lab",
                interval: 2,
                weekday: 1,
                start,
                end,
                from: "10:00",
                to: "11:30",
                changes: {},
                ...patch,
              },
            ],
          },
        ],
      },
    ],
  };
}
test("exact time, conservative room, term, consent, parity, dedup and expiry", () => {
  const a = school(),
    policy = demo().profiles.p2;
  const compare = (b: Academic) => compatible(a, b, policy, policy, "2027-02-01", true);
  expect(compatible(a, a, policy, policy, "2027-02-01")).toBe(0);
  expect(compare(school({ room: "D-209" }))).toBe(1);
  for (const patch of [
    { room: "D209" },
    { from: "10:05" },
    { start: "2027-01-25" },
    { end: "2027-02-07" },
    { location: "Online" as const },
  ])
    expect(compare(school(patch))).toBe(0);
  const b = school();
  b.terms[0].courses[0].section = "2";
  expect(compare(b)).toBe(0);
  b.terms[0].courses[0].section = "";
  b.terms[0].courses.push({ ...b.terms[0].courses[0], id: "x" });
  expect(compare(b)).toBe(1);
  b.terms[0].campus = "qc105-1";
  expect(compare(b)).toBe(0);
  expect(compatible(a, a, policy, { ...policy, approved: false }, "2027-02-01", true)).toBe(0);
  expect(compatible(a, a, policy, policy, "2027-05-19", true)).toBe(0);
});
test("a withdrawn group invitation is no longer actionable", () => {
  let s = act(demo(), { action: "create", name: "Friends" });
  const id = s.groups[0].id;
  s = act(s, { action: "invite", id, who: "p2" });
  s = act(s, { action: "withdraw", id, who: "p2" });
  const target = swap(s, "p2");
  expect(view(target).inbox).toEqual([]);
  expect(() => act(target, { action: "join", id })).toThrow();
  expect(view(s).groups[0].members).toHaveLength(1);
});
test("failed writes do not mutate the input and lookup budgets expire", () => {
  let s = demo();
  for (let i = 0; i < 12; i++) s = act(s, { action: "lookup", name: "Missing" });
  const original = JSON.stringify(s);
  expect(() => act(s, { action: "lookup", name: "maya.r" })).toThrow("Limited");
  expect(JSON.stringify(s)).toBe(original);
  expect(s.search).toBe("");
  expect(
    applySocial(
      s,
      {
        operation: crypto.randomUUID(),
        revision: s.revision,
        command: { action: "lookup", name: "maya.r" },
      },
      now + 61000,
    ).search,
  ).toBe("maya.r");
});
test("duplicate lecture and lab rows never create a second shared class", () => {
  const a = school(),
    term = a.terms[0],
    c = term.courses[0];
  c.meetings.push({ ...c.meetings[0], weekday: 2, id: "lab" });
  term.courses.push({ ...c, id: "duplicate" });
  const policy = demo().profiles.p2;
  expect(compatible(a, a, policy, policy, "2027-02-01", true)).toBe(1);
});
