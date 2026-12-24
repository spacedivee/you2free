import { expect, test } from "vitest";
import { action, body, dayMs, SampleChat } from "../../shared/messages";
import { applySocial, demo } from "../../shared/social";

const send = {
  kind: "send" as const,
  revision: 0,
  peer: "p2",
  edge: "a",
  id: crypto.randomUUID(),
  body: "Sample",
};
const { edge, id } = send;
const sender = demo(),
  recipient = { ...demo(), actor: "p2" };
const read = { kind: "history" as const, revision: 0, peer: "p1", edge };
const seen = { kind: "seen" as const, revision: 0, peer: "p1", edge, ids: [id] };
const counts = { kind: "counts" as const, revision: 0 };
test("first recorded view is recipient-only and immutable, with exact elapsed expiry", () => {
  const chat = new SampleChat();
  chat.run(sender, send, 0);
  chat.run(sender, { ...seen, peer: "p2" }, 1);
  expect(chat.run(recipient, read, 2).rows[0].seen).toBeNull();
  expect(chat.run(recipient, counts, 3)).toMatchObject({ counts: { p1: 1 }, rows: [] });
  chat.run(recipient, seen, 4);
  chat.run(recipient, seen, 20);
  expect(chat.run(recipient, counts, 30).counts).toEqual({});
  expect(chat.run(recipient, read, dayMs + 3).rows[0]).toMatchObject({
    seen: 4,
    expires: dayMs + 4,
  });
  expect(chat.run(sender, { ...read, peer: "p2" }, dayMs + 4).rows).toEqual([]);
});
test("last millisecond starts the full day, exact unseen deadline denies", () => {
  for (const delay of [0, 1]) {
    const chat = new SampleChat();
    chat.run(sender, send, 0);
    chat.run(recipient, seen, dayMs * 30 - delay);
    expect(chat.run(recipient, read, dayMs * 30).rows).toHaveLength(delay);
    expect(chat.run(recipient, read, dayMs * 31 - 1).rows).toEqual([]);
  }
});
test("accepted friends, edge generation and revision are mandatory", () => {
  for (const who of ["p1", "p3", "p5"])
    expect(() => new SampleChat().run(sender, { ...send, peer: who }, 1)).toThrow();
  for (const actor of ["p1", "p2"]) {
    const chat = new SampleChat();
    chat.run(sender, send, 0);
    const state = applySocial(
      { ...sender, actor },
      {
        command: { action: "block", who: actor === "p1" ? "p2" : "p1" },
        revision: 0,
        operation: crypto.randomUUID(),
      },
      1,
    );
    expect(() => chat.run(state, { ...send, revision: 1 }, 2)).toThrow();
    expect(chat.run(recipient, read, 3).rows).toEqual([]);
  }
  const chat = new SampleChat();
  chat.run(sender, send, 0);
  const changed = demo();
  changed.edges["p1|p2"].id = "new";
  expect(() => chat.run(changed, send, 1)).toThrow();
  expect(chat.run({ ...changed, actor: "p2" }, { ...read, edge: "new" }, 2).rows).toEqual([]);
  expect(() => chat.run(sender, { ...send, revision: 2 }, 3)).toThrow();
});
test("bounded UTF-8 and payloads, retry, rate limit and stable history", () => {
  expect(body.safeParse("🙂".repeat(500)).success).toBe(true);
  for (const text of ["   ", "🙂".repeat(501), "\0", "\ud800"])
    expect(body.safeParse(text).success).toBe(false);
  expect(action.safeParse({ ...seen, ids: Array(51).fill(id) }).success).toBe(false);
  const chat = new SampleChat();
  chat.run(sender, send, 0);
  chat.run(sender, send, 1);
  expect(() => chat.run(sender, { ...send, body: "different" }, 1)).toThrow();
  for (let i = 1; i < 60; i++)
    chat.run(sender, { ...send, id: crypto.randomUUID() }, Math.floor(i / 20) * 60000);
  expect(() => chat.run(sender, { ...send, id: crypto.randomUUID() }, 120001)).toThrow("Limited");
  const page = chat.run(recipient, read, 120002);
  expect(page.more).toBe(true);
  expect(page.rows).toHaveLength(50);
  const earlier = chat.run(recipient, { ...read, before: page.rows[0].seq }, 120003);
  expect(earlier.rows).toHaveLength(10);
  expect(earlier.rows[0].id).toBe(id);
  chat.run(recipient, { ...seen, ids: [page.rows[0].id] }, 120004);
  expect(chat.run(recipient, counts, 120005).counts).toEqual({ p1: 59 });
});
