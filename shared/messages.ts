import { z } from "zod";
import { cast, type Demo, friends } from "./social";
export const dayMs = 86400000;
export const bytes = (text: string) => new TextEncoder().encode(text).length;
export const body = z
  .string()
  .max(2000)
  .refine(
    (t) =>
      !!t.trim() &&
      bytes(t) <= 2000 &&
      !t.includes("\0") &&
      new TextDecoder().decode(new TextEncoder().encode(t)) === t,
  );
const rev = { revision: z.int().nonnegative() };
const target = { ...rev, peer: z.string().max(36), edge: z.string().min(1).max(48) };
export const action = z.discriminatedUnion("kind", [
  z.strictObject({ ...rev, kind: z.literal("counts") }),
  z.strictObject({ ...target, kind: z.literal("history"), before: z.int().positive().optional() }),
  z.strictObject({ ...target, kind: z.literal("send"), id: z.uuid(), body }),
  z.strictObject({ ...target, kind: z.literal("seen"), ids: z.array(z.uuid()).min(1).max(50) }),
]);
export type Action = z.infer<typeof action>;
const bubble = z.strictObject({
  seq: z.int(),
  id: z.uuid(),
  sender: z.string(),
  body,
  sent: z.int(),
  seen: z.int().nullable(),
  expires: z.int(),
});
export type Bubble = z.infer<typeof bubble>;
export const response = z.strictObject({
  now: z.int(),
  rows: z.array(bubble).max(50),
  more: z.boolean(),
  counts: z.record(z.string(), z.int()),
  next: z.int().nullable(),
});
export type Response = z.infer<typeof response>;
export const empty = (now: number): Response => ({
  now,
  rows: [],
  more: false,
  counts: {},
  next: null,
});
export function edges(s: Demo) {
  return (s.people ?? cast)
    .filter((p) => friends(s, s.actor, p.id))
    .map((p) => ({ peer: p.id, edge: s.edges[[s.actor, p.id].sort().join("|")].id }));
}
export function permitted(s: Demo, q: Action) {
  return (
    s.revision === q.revision &&
    s.profiles[s.actor]?.active &&
    (q.kind === "counts" || edges(s).some((x) => x.peer === q.peer && x.edge === q.edge))
  );
}
type Row = Bubble & { recipient: string; edge: string };
export class SampleChat {
  private rows: Row[] = [];
  private seq = 0;
  private receipts = new Map<string, number>();
  clear() {
    this.rows = [];
    this.seq = 0;
    this.receipts.clear();
  }
  purge(s: Demo, now: number) {
    for (const [key, deadline] of this.receipts) if (now >= deadline) this.receipts.delete(key);
    this.rows = this.rows.filter(
      (m) =>
        m.expires > now &&
        friends(s, m.sender, m.recipient) &&
        s.edges[[m.sender, m.recipient].sort().join("|")]?.id === m.edge,
    );
  }
  run(s: Demo, input: Action, now: number) {
    const q = action.parse(input);
    this.purge(s, now);
    if (!permitted(s, q)) throw Error("Unavailable");
    const result = empty(now);
    const actor = s.actor;
    if (q.kind === "counts") {
      for (const m of this.rows)
        if (m.recipient === actor && m.seen === null) {
          result.counts[m.sender] = (result.counts[m.sender] ?? 0) + 1;
          result.next = Math.min(result.next ?? Infinity, m.expires);
        }
      return result;
    }
    const rows = this.rows.filter(
      (m) =>
        m.edge === q.edge &&
        ((m.sender === actor && m.recipient === q.peer) ||
          (m.sender === q.peer && m.recipient === actor)),
    );
    if (q.kind === "send") {
      const old = this.rows.find((m) => m.sender === actor && m.id === q.id);
      if (old) {
        if (old.body !== q.body || !rows.includes(old)) throw Error("Conflict");
        return result;
      }
      if (this.receipts.has(actor + q.id)) throw Error("Conflict");
      if (
        this.rows.length >= 500 ||
        this.rows.filter((m) => m.sender === actor && m.sent > now - 60000).length >= 20
      )
        throw Error("Limited");
      this.receipts.set(actor + q.id, now + 2 * dayMs);
      this.rows.push({
        seq: ++this.seq,
        id: q.id,
        body: q.body,
        sender: actor,
        recipient: q.peer,
        edge: q.edge,
        sent: now,
        seen: null,
        expires: now + 30 * dayMs,
      });
    } else if (q.kind === "seen") {
      for (const m of rows)
        if (m.recipient === actor && m.seen === null && now >= m.sent && q.ids.includes(m.id)) {
          m.seen = now;
          m.expires = now + dayMs;
        }
    } else {
      const earlier = rows.filter((m) => m.seq < (q.before ?? Infinity));
      result.more = earlier.length > 50;
      result.rows = earlier.slice(-50).map(({ recipient, edge, ...m }) => m);
    }
    return result;
  }
}
