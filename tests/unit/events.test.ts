import { expect, test } from "vitest";
import { resolveCalendar, wall } from "../../shared/calendar";
import { type EventAction, sharedRecords } from "../../shared/events";
import { applySocial, type Command, type Demo, demo, project } from "../../shared/social";

const day = 86400000,
  now = Date.UTC(2030, 0, 1),
  start = now + day * 3;
const details = {
  start,
  end: start + 3600000,
  title: "Picnic",
  place: "Park",
  description: "Lunch",
  zone: "America/Toronto",
};
const publish: EventAction = { kind: "publish", guests: ["p2", "p2"], details };
const command = (s: Demo, command: Command, time = now) =>
  applySocial(s, { revision: s.revision, operation: crypto.randomUUID(), command }, time);
const act = (s: Demo, event: EventAction, time = now) =>
  command(s, { action: "event", event }, time);
const view = (s: Demo) => project(s, now);
const records = (s: Demo) => sharedRecords(view(s).events);
const role = (s: Demo, who: string) => command(s, { action: "switch", who });
function fixture() {
  const host = act(demo(), publish);
  const id = view(host).events[0].id;
  const guest = role(host, "p2");
  const accept: EventAction = { kind: "reply", id, response: "Accepted" };
  const edit: EventAction = { kind: "edit", id, details, ack: true, guests: ["p2"] };
  return { host, guest, id, accept, edit };
}
test("one canonical event, private invitations and reversible RSVPs", () => {
  const { host, guest, id, accept } = fixture();
  expect(records(host)).toHaveLength(1);
  expect(view(host).events[0].members).toHaveLength(1);
  expect(records(guest)).toHaveLength(0);
  expect(view(guest).events[0].members).toEqual([]);
  expect(view(guest).inbox.filter((n) => n.kind === "eventInvite")).toHaveLength(1);
  expect(view(role(host, "p3")).events).toEqual([]);
  const accepted = act(guest, accept);
  expect(records(accepted)).toEqual(records(host));
  expect(act(accepted, accept).inbox).toEqual(accepted.inbox);
  const maybe = act(accepted, { ...accept, response: "Maybe" });
  expect(records(maybe)[0].base.status).toBe("Tentative");
  expect(records(act(maybe, { ...accept, response: "Declined" }))).toHaveLength(0);
  expect(() => act(guest, { kind: "cancel", id })).toThrow();
  expect(() => act(host, accept)).toThrow();
  expect(() => act(guest, accept, details.end)).toThrow();
});
test("material edits, rescheduling, generation and cancellation override responses", () => {
  const { guest, accept, id, edit } = fixture();
  const host = role(act(guest, accept), "p1");
  const cosmetic = act(host, { ...edit, details: { ...details, title: "Picnic!" } });
  expect(records(role(cosmetic, "p2"))[0].base.status).toBe("Busy");
  const move = { ...edit, details: { ...details, start: start + day, end: details.end + day } };
  expect(() => act(host, { ...move, ack: false })).toThrow();
  const moved = act(host, move);
  const stale = role(moved, "p2");
  expect(records(stale)[0].base).toMatchObject({
    status: "Tentative",
    start: "2030-01-04",
    from: "19:00",
  });
  expect(() =>
    applySocial(
      stale,
      {
        revision: guest.revision,
        operation: crypto.randomUUID(),
        command: { action: "event", event: accept },
      },
      now,
    ),
  ).toThrow();
  expect(records(act(stale, accept))[0].base.status).toBe("Busy");
  const removed = act(moved, { ...edit, guests: [] });
  expect(view(role(removed, "p2")).events).toEqual([]);
  const invited = act(removed, edit);
  expect(view(invited).events[0].members[0]).toMatchObject({ generation: 2, response: "Pending" });
  const cancelled = role(act(invited, { kind: "cancel", id }), "p2");
  expect(records(cancelled)).toEqual([]);
  expect(() => act(cancelled, accept)).toThrow();
  expect(
    view(cancelled)
      .inbox.filter((n) => n.source === id)
      .map((n) => n.kind),
  ).toEqual(["eventCancel"]);
});
test("failure is atomic and blocks remove visibility and notices", () => {
  const { host, guest, accept } = fixture();
  for (const id of ["p1", "p3", "p6"])
    expect(() => act(host, { ...publish, guests: ["p2", id] })).toThrow();
  expect(host.events).toHaveLength(1);
  const blocked = command(act(guest, accept), { action: "block", who: "p1" });
  expect(view(blocked).events).toEqual([]);
  expect(view(blocked).inbox.some((n) => n.kind.startsWith("event"))).toBe(false);
  expect(view(role(blocked, "p1")).events[0].members).toEqual([]);
});
test("opt-in reminder window honors revision, response, cancellation and start", () => {
  const { guest, accept, id, edit } = fixture();
  const opted = act(guest, { kind: "reminders", enabled: true });
  const has = (s: Demo, t = start - day) => project(s, t).events[0].reminder;
  expect(has(opted)).toBe(false);
  const accepted = act(opted, accept);
  expect(has(accepted)).toBe(true);
  expect(has(accepted, start)).toBe(false);
  expect(has(act(accepted, { kind: "reminders", enabled: false }))).toBe(false);
  const host = role(accepted, "p1");
  expect(has(role(act(host, { ...edit, details: { ...details, place: "Cafe" } }), "p2"))).toBe(
    false,
  );
  expect(has(role(act(host, { kind: "cancel", id }), "p2"))).toBe(false);
  expect(has(act(opted, accept, start - day + 1))).toBe(false);
});
test("the two 01:30 instants on a fall-back day stay one hour apart", () => {
  const zone = details.zone;
  const start = wall("2030-11-03", "01:30", zone, "earlier");
  const end = wall("2030-11-03", "01:30", zone, "later");
  expect(end - start).toBe(3600000);
  const host = act(demo(), { ...publish, details: { ...details, start, end } });
  const cal = resolveCalendar(records(host), { start: "2030-11-03", end: "2030-11-04", zone }, 1);
  expect(cal.slots).toHaveLength(1);
  expect(cal.slots[0]).toMatchObject({ start, end });
});
