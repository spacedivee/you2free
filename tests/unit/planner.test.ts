import { expect, test } from "vitest";
import { add, midnight } from "../../shared/calendar";
import {
  allowedHours,
  authorize,
  comparison,
  fictional,
  type Partition,
  recommend,
  sweep,
} from "../../shared/planner";
import { demo } from "../../shared/social";

const zone = "America/Toronto";
const start = "2027-01-18";
const range = { start, end: add(start, 1), zone };
const q = comparison.parse({
  schemaVersion: 1,
  revision: 0,
  range,
  selection: { participantIds: ["p2", "p2"] },
  duration: 60,
  mode: "strict",
  hours: { from: "09:00", to: "16:00" },
  weekdays: [1, 2, 3, 4, 5, 6, 7],
});
const free = (start: number, end: number): Partition[number] => ({ start, end, status: "Free" });
test("worked Toronto example, exact intersection and cancellation", () => {
  const parts = ["p1", "p2", "p3"].map((id) => fictional(id, range) ?? []);
  const at = (min: number) => midnight(start, zone) + min * 60000;
  const options = (duration: number) => recommend({ ...q, duration }, ["p2", "p3"], parts, 0);
  expect(options(15).windows).toEqual(
    [
      [720, 750],
      [810, 840],
      [900, 960],
    ].map(([a, b]) => ({ start: at(a), end: at(b) })),
  );
  expect(options(60).slots[0]).toEqual({
    start: at(900),
    end: at(960),
    states: ["Free", "Free", "Free"],
  });
  parts[1] = parts[1].map((p) => (p.start === at(840) ? free(p.start, p.end) : p));
  expect(options(60).windows).toEqual([{ start: at(810), end: at(960) }]);
});
test("one feasible off-grid start and alternating coverage", () => {
  const allowed = [{ start: 600, end: 720 }];
  expect(
    sweep([[free(607, 667)], [free(600, 720)]], allowed, 60, false).candidates.map((x) => x.start),
  ).toEqual([607]);
  const rotating = sweep(
    [[free(600, 660)], [free(600, 630)], [free(630, 660)]],
    allowed,
    60,
    false,
  );
  expect(rotating.candidates[0].confirmed).toBe(1);
  expect(rotating.windows).toEqual([]);
});
test("tentative organizer is only eligible in flexible mode", () => {
  const p: Partition = [free(0, 5), { start: 5, end: 10, status: "Tentative" }];
  expect(sweep([p], [free(0, 10)], 10, false).candidates).toEqual([]);
  expect(sweep([p], [free(0, 10)], 10, true).candidates[0].states).toEqual(["Tentative"]);
  expect(p[0].end).toBe(5);
});
test("incomplete and missing data fail closed", () => {
  for (const part of [null, [], [free(0, 10)]])
    expect(recommend(q, ["p2"], [fictional("p1", range), part], 0)).toMatchObject({
      complete: false,
      ids: [],
      slots: [],
      windows: [],
    });
});
test("grants are directional and required for every member", () => {
  const d = demo();
  expect(authorize(d, q)).toEqual(["p2"]);
  const groupId = crypto.randomUUID();
  d.groups.push({
    id: groupId,
    name: "Group",
    description: "",
    owner: "p1",
    members: ["p1", "p2"],
    pending: [],
    offer: "",
  });
  const group = { ...q, selection: { groupId } };
  expect(authorize(d, group)).toEqual(["p2"]);
  d.groups[0].members.push("p3");
  expect(authorize(d, group)).toBeNull();
  expect(authorize(d, { ...q, revision: 1 })).toBeNull();
  d.blocks.push("p1:p2");
  expect(authorize(d, q)).toBeNull();
  d.blocks = [];
  d.grants = ["p1:p2"];
  expect(authorize(d, q)).toBeNull();
});
test("local dates respect DST, limits and exclusions", () => {
  for (const [start, h] of [
    ["2027-03-14", 23],
    ["2027-11-07", 25],
  ] as const) {
    const input = { ...q, range: { start, end: add(start, 1), zone }, hours: null };
    const [s] = allowedHours(input, 0);
    expect(s.end - s.start).toBe(h * 3600000);
    expect(allowedHours({ ...input, weekdays: [1] }, 0)).toEqual([]);
  }
  expect(comparison.safeParse({ ...q, range: { ...range, end: add(start, 32) } }).success).toBe(
    false,
  );
  for (const duration of [14, 721])
    expect(comparison.safeParse({ ...q, duration }).success).toBe(false);
});
test("best whole-duration result agrees with exhaustive discrete oracle", () => {
  let seed = 369;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed;
  };
  for (let i = 0; i < 200; i++) {
    const p: Partition[] = Array.from({ length: 4 }, () =>
      Array.from({ length: 16 }, (_, j) => ({
        ...free(j, j + 1),
        status: (["Free", "Busy", "Tentative"] as const)[random() % 3],
      })),
    );
    const duration = 1 + (random() % 6);
    for (const flexible of [true, false]) {
      const oracle = [];
      for (let t = 0; t <= 16 - duration; t++) {
        const states = p.map((row) => {
          const part = row.slice(t, t + duration);
          return part.some((x) => x.status === "Busy")
            ? "Busy"
            : part.some((x) => x.status === "Tentative")
              ? "Tentative"
              : "Free";
        });
        if (states[0] === "Busy" || (!flexible && states[0] === "Tentative")) continue;
        oracle.push({
          start: t,
          score: states.reduce(
            (n, s) => n + (s === "Free" ? 10 : flexible && s === "Tentative" ? 1 : 0),
            0,
          ),
        });
      }
      expect(sweep(p, [free(0, 16)], duration, flexible).candidates[0]?.start).toBe(
        oracle.sort((a, b) => b.score - a.score)[0]?.start,
      );
    }
  }
});
test("bounded 31-day, twelve-person comparison with 24,000 segments", () => {
  const end = add(start, 31),
    lo = midnight(start, zone),
    hi = midnight(end, zone);
  const at = (i: number) => Math.floor(lo + ((hi - lo) * i) / 2000);
  const people: Partition[] = Array.from({ length: 12 }, () =>
    Array.from({ length: 2000 }, (_, i) => ({
      ...free(at(i), at(i + 1)),
      status: i % 2 ? "Busy" : "Free",
    })),
  );
  const ids = people.slice(1).map((_, i) => String(i));
  const before = performance.now();
  const r = recommend(
    { ...q, range: { start, end, zone }, duration: 15, hours: null },
    ids,
    people,
    0,
  );
  console.log("Bounded comparison ms", Math.round(performance.now() - before));
  expect(r.limited).toBe(true);
  expect(r.slots).toHaveLength(20);
  expect(r.windows).toHaveLength(60);
  expect(r.slots[0].states).toEqual(Array(12).fill("Free"));
});
