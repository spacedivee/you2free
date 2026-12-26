import { z } from "zod";
import { event, inZone, type RecordItem, wall } from "./calendar";

const reply = z.enum(["Accepted", "Maybe", "Declined"]);
const details = z.strictObject({
  title: event.shape.title,
  place: event.shape.location,
  description: event.shape.notes,
  start: z.int().min(0).max(7258118400000),
  end: z.int().min(0).max(7258118400000),
  zone: event.shape.zone,
});
const guest = z.union([z.string().regex(/^p[1-6]$/), z.uuid()]);
const guests = z.array(guest).max(24);
export const eventAction = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("publish"), details, guests }),
  z.strictObject({ kind: z.literal("edit"), id: z.uuid(), details, guests, ack: z.boolean() }),
  z.strictObject({ kind: z.literal("cancel"), id: z.uuid() }),
  z.strictObject({ kind: z.literal("reply"), id: z.uuid(), response: reply }),
  z.strictObject({ kind: z.literal("reminders"), enabled: z.boolean() }),
]);
export type EventAction = z.infer<typeof eventAction>;
const member = z.strictObject({
  id: guest,
  generation: z.int(),
  response: z.union([reply, z.literal("Pending")]),
  revision: z.int(),
  changed: z.int(),
  revoked: z.boolean(),
});
type Member = z.infer<typeof member>;
const common = details.extend({
  id: z.uuid(),
  host: guest,
  version: z.int(),
  revision: z.int(),
  cancelled: z.boolean(),
  scheduled: z.int(),
});
export type Meeting = z.infer<typeof common> & { members: Member[] };
export const letter = common.extend({
  members: z.array(member),
  self: member.nullable(),
  reminder: z.boolean(),
});
export type Letter = z.infer<typeof letter>;
export const eventNotices = z.enum(["eventInvite", "eventUpdate", "eventCancel", "eventResponse"]);
export type Book = { events?: Meeting[]; reminders?: Record<string, number> };
export const stale = (e: Letter, m: Member) =>
  m.revision !== e.revision && (m.response === "Accepted" || m.response === "Maybe");
export function letters(book: Book, actor: string, now: number) {
  const result: Letter[] = [];
  for (const e of book.events ?? []) {
    const self = e.members.find((m) => m.id === actor && !m.revoked) ?? null;
    if (e.host !== actor && !self) continue;
    const due = e.start - 86400000;
    const enabled = book.reminders?.[actor];
    const reminder =
      enabled !== undefined &&
      enabled <= due &&
      e.scheduled <= due &&
      due <= now &&
      now < e.start &&
      !e.cancelled &&
      (!self ||
        (self.response === "Accepted" && self.revision === e.revision && self.changed <= due));
    result.push({
      ...e,
      self,
      reminder,
      members: e.host === actor ? e.members.filter((m) => !m.revoked) : [],
    });
  }
  return result.sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}
function requireValid(ok: unknown): asserts ok {
  if (!ok) throw Error("Unavailable");
}
export function changeEvent(
  book: Book,
  actor: string,
  c: EventAction,
  now: number,
  eligible: (id: string) => boolean,
  safe: (a: string, b: string) => boolean,
  send: (id: string, kind: z.infer<typeof eventNotices>, source: string) => void,
) {
  if (c.kind === "reminders") {
    book.reminders ??= {};
    if (c.enabled) book.reminders[actor] ??= now;
    else delete book.reminders[actor];
    return;
  }
  book.events ??= [];
  const events = book.events;
  const existing = c.kind === "publish" ? undefined : events.find((e) => e.id === c.id);
  if (c.kind !== "publish") {
    requireValid(existing && !existing.cancelled && existing.end > now);
    if (c.kind === "reply") {
      const m = existing.members.find((m) => m.id === actor && !m.revoked);
      requireValid(m && safe(actor, existing.host));
      if (m.response === c.response && m.revision === existing.revision) return;
      Object.assign(m, { response: c.response, revision: existing.revision, changed: now });
      send(existing.host, "eventResponse", existing.id);
      return;
    }
    requireValid(existing.host === actor);
    if (c.kind === "cancel") {
      existing.cancelled = true;
      existing.version++;
      for (const m of existing.members) if (!m.revoked) send(m.id, "eventCancel", existing.id);
      return;
    }
  }
  const { details: d } = c;
  requireValid(
    d.end > now &&
      d.end > d.start &&
      d.end - d.start <= 86400000 &&
      d.start % 60000 === 0 &&
      d.end % 60000 === 0,
  );
  const ids = [...new Set(c.guests)];
  const e: Meeting = existing ?? {
    ...d,
    id: crypto.randomUUID(),
    host: actor,
    version: 0,
    revision: 1,
    scheduled: now,
    cancelled: false,
    members: [],
  };
  for (const id of ids) {
    requireValid(
      id !== actor &&
        safe(actor, id) &&
        (e.members.some((m) => m.id === id && !m.revoked) || eligible(id)),
    );
    requireValid(ids.every((other) => other === id || safe(other, id)));
  }
  if (!existing) {
    requireValid(events.filter((e) => e.host === actor).length < 50);
    events.push(e);
  }
  const material = e.start !== d.start || e.end !== d.end || e.place !== d.place;
  if (material) {
    requireValid(c.kind === "edit" && c.ack);
    e.revision++;
    e.scheduled = now;
  }
  const changed =
    material || e.title !== d.title || e.description !== d.description || e.zone !== d.zone;
  Object.assign(e, d);
  e.version++;
  for (const m of e.members) if (!ids.includes(m.id)) m.revoked = true;
  for (const id of ids) {
    const prior = e.members.find((m) => m.id === id);
    if (prior && !prior.revoked) {
      if (changed) send(id, "eventUpdate", e.id);
      continue;
    }
    const next: Member = {
      id,
      generation: (prior?.generation ?? 0) + 1,
      response: "Pending",
      revision: e.revision,
      changed: now,
      revoked: false,
    };
    if (prior) Object.assign(prior, next);
    else e.members.push(next);
    send(id, "eventInvite", e.id);
  }
}

export function sharedRecords(list: Letter[]): RecordItem[] {
  const result: RecordItem[] = [];
  for (const e of list) {
    const m = e.self;
    if (e.cancelled || (m && (m.response === "Declined" || m.response === "Pending"))) continue;
    const point = (ms: number) => {
      const t = inZone(ms, e.zone),
        day = t.toPlainDate().toString(),
        time = t.toPlainTime().toString({ smallestUnit: "minute" });
      return {
        day,
        time,
        fold: wall(day, time, e.zone, "earlier") === ms ? ("earlier" as const) : ("later" as const),
      };
    };
    const start = point(e.start),
      end = point(e.end);
    result.push({
      id: "shared:" + e.id,
      version: e.version,
      exceptions: {},
      base: {
        title: e.title,
        location: e.place,
        notes: e.description,
        category: "social.other",
        zone: e.zone,
        status: m && (m.response === "Maybe" || stale(e, m)) ? "Tentative" : "Busy",
        start: start.day,
        end: end.day,
        from: start.time,
        to: end.time,
        startFold: start.fold,
        endFold: end.fold,
        rule: null,
      },
    });
  }
  return result;
}
