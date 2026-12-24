import { afterAll, beforeAll, expect, test } from "vitest";
import { problem } from "../../shared/problems";
import { item, list } from "../fixture/contracts";
import { migrate, runtime, type Store, seed, setup } from "../support/storage";

const mf = runtime();
let db: Store;
beforeAll(async () => {
  db = await setup(mf);
}, 30000);
afterAll(() => mf.dispose());
const base = "http://localhost/api/v1/fixtures";
const valid = { label: "  Alpha item ", start: 10, end: 20 };
function send(
  method = "POST",
  data: unknown = valid,
  id = "",
  actor = "alpha",
  key: string = crypto.randomUUID(),
  version = 1,
  type = "application/json",
) {
  return mf.dispatchFetch(base + id, {
    method,
    body: ["GET", "DELETE"].includes(method)
      ? undefined
      : typeof data === "string"
        ? data
        : JSON.stringify(data),
    headers: {
      "Content-Type": type,
      "X-Test-Actor": actor,
      "Idempotency-Key": key,
      "If-Match": '"' + version + '"',
    },
  });
}
async function count(table: "fixture_item" | "fixture_operation") {
  return db.prepare("SELECT count(*) AS n FROM " + table).first("n");
}
async function read(res: Awaited<ReturnType<typeof send>>) {
  return item.parse(((await res.json()) as { data: unknown }).data);
}
test("validation and access reject before persistence", async () => {
  for (const [value, status] of [
    [null, 422],
    [{}, 422],
    [{ ...valid, label: 5 }, 422],
    [{ ...valid, end: 10 }, 422],
    [{ ...valid, label: "a".repeat(81) }, 422],
    [{ ...valid, label: " " }, 422],
    [{ ...valid, owner_id: "beta" }, 422],
    ["{", 400],
    ["a".repeat(4097), 413],
  ] as const) {
    const response = await send("POST", value);
    expect(response.status).toBe(status);
    expect(response.headers.get("Content-Type")).toContain("application/problem+json");
    expect(problem.parse(await response.json()).requestId).toBe(
      response.headers.get("X-Request-Id"),
    );
  }
  expect((await send("POST", valid, "", "")).status).toBe(401);
  expect((await send("POST", valid, "", "alpha", undefined, 1, "text/plain")).status).toBe(415);
  expect(await count("fixture_item")).toBe(0);
  expect(await count("fixture_operation")).toBe(0);
});
test("concurrent replay, conflict, owner scope, guarded edits and deletion", async () => {
  const key = crypto.randomUUID();
  const create = () => send("POST", valid, "", "alpha", key);
  const pair = await Promise.all([create(), create()]);
  expect(pair.map((r) => r.status).sort()).toEqual([200, 201]);
  const first = await read(pair[0]);
  expect(await read(pair[1])).toEqual(first);
  expect(first.label).toBe("Alpha item");
  expect(await read(await create())).toEqual(first);
  expect((await send("POST", { ...valid, end: 24 }, "", "alpha", key)).status).toBe(409);
  expect(await count("fixture_item")).toBe(1);
  expect(await count("fixture_operation")).toBe(1);
  const path = "/" + first.id;
  for (const method of ["GET", "PUT", "DELETE"])
    expect((await send(method, valid, path, "beta")).status).toBe(404);
  const saves = await Promise.all(
    ["A", "B"].map((label) => send("PUT", { ...valid, label }, path)),
  );
  expect(saves.map((r) => r.status).sort()).toEqual([200, 412]);
  expect((await read(await send("GET", null, path))).version).toBe(2);
  expect((await send("DELETE", null, path)).status).toBe(412);
  expect(await count("fixture_operation")).toBe(1);
  expect((await send("DELETE", null, path, "alpha", undefined, 2)).status).toBe(204);
  expect((await create()).status).toBe(404);
  expect(await count("fixture_item")).toBe(0);
  expect((await send("POST", valid, "", "beta", key)).status).toBe(201);
}, 30000);
test("bounded keyset pagination includes overlaps and stable ties", async () => {
  const ids = [];
  for (const start of [2, 10, 10, 10, 12, 20])
    ids.push((await read(await send("POST", { ...valid, start, end: start + 15 }))).id);
  const page = (filters: unknown) =>
    send("GET", null, "?range=" + encodeURIComponent(JSON.stringify(filters)));
  const filters = { from: 10, to: 20, limit: 2 };
  const seen = [];
  let after: ReturnType<typeof list.parse>["next"] | undefined;
  do {
    const result = list.parse(await (await page({ ...filters, after })).json());
    seen.push(...result.data.map((v) => v.id));
    after = result.next;
    if (after) expect((await page({ ...filters, from: 9, after })).status).toBe(422);
  } while (after);
  expect(seen).toEqual([ids[0], ...ids.slice(1, 4).sort(), ids[4]]);
  for (const bad of [{ sort: "other" }, { limit: 101 }, { to: 8000000000 }, { after: {} }])
    expect((await page({ ...filters, ...bad })).status).toBe(422);
}, 30000);
test("batch rollback, FK and restrictive deletion", async () => {
  const insert = db.prepare("INSERT INTO fixture_item VALUES ('invalid',?,'Example',0,?,1,0,0)");
  await expect(
    db.batch([db.prepare("INSERT INTO fixture_owner VALUES ('new','New')"), insert.bind("new", 0)]),
  ).rejects.toThrow();
  expect(await db.prepare("SELECT id FROM fixture_owner WHERE id='new'").first()).toBeNull();
  await expect(insert.bind("missing", 10).run()).rejects.toThrow();
  await expect(db.prepare("DELETE FROM fixture_owner WHERE id='alpha'").run()).rejects.toThrow();
  expect(await db.prepare("PRAGMA foreign_key_check").raw()).toEqual([]);
});
test("fresh and upgraded schema converge, repeat apply is safe", async () => {
  const old = runtime();
  try {
    const previous = await old.getD1Database("DB");
    await migrate(previous, 1);
    await previous.prepare("INSERT INTO fixture_owner VALUES ('alpha','Example')").run();
    await seed(previous, 3);
    await migrate(previous);
    await migrate(previous);
    const schema = "SELECT name,sql FROM sqlite_schema WHERE name LIKE 'fixture_%' ORDER BY name";
    expect(await previous.prepare(schema).raw()).toEqual(await db.prepare(schema).raw());
    expect(await previous.prepare("SELECT count(*) FROM fixture_item").first()).toEqual({
      "count(*)": 3,
    });
  } finally {
    await old.dispose();
  }
}, 30000);
