import { expect, test } from "vitest";
import { identityHarness } from "../identity/safety";
import { migrate, runtime } from "../support/storage";

test("synthetic identity, block, assigned case and interrupted freeze", async () => {
  const mf = runtime();
  try {
    const db = await mf.getD1Database("DB");
    await migrate(db, 3);
    const api = identityHarness(db);
    const results = await Promise.allSettled([
      api.seed("a", "Example_A"),
      api.seed("b", "example_a"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const a = results[0].status === "fulfilled" ? "a" : "b";
    const b = "other";
    expect(await db.prepare("SELECT count(*) AS n FROM fixture_preferences").first("n")).toBe(1);
    await api.seed(b, "Example_B");
    await api.seed("third", "Example_C");
    expect(await api.settings(a)).toEqual({ onboarded: 0, sharing: 0, discovery: 0, revision: 1 });
    const change = { version: 1, shareWithFriends: true, discoverable: false };
    expect(await api.save(a, 1, change)).toEqual({ sharing: 1, discovery: 0, revision: 2 });
    expect(await api.save(a, 1, change)).toBeNull();
    expect(await api.save(a, 1, { ...change, version: 2, shareWithFriends: false })).toMatchObject({
      sharing: 0,
    });
    await expect(api.block(a, a, 1)).rejects.toThrow();
    await api.block(a, b, 1);
    await api.block(a, b, 2);
    await api.unblock(b, a);
    expect(await api.pairClear(a, b)).toBeNull();
    expect(await api.pairClear(b, a)).toBeNull();
    expect(await api.pairClear(b, "third")).toBe(1);
    const receipt = await api.report(a, b, "spam", "Synthetic example", 100);
    if (!receipt) throw Error("Missing receipt");
    expect(Object.keys(receipt).sort()).toEqual(["id", "status"]);
    expect(await api.evidence(b, receipt.id, 1)).toBeNull();
    expect(await api.evidence("reviewer-2", receipt.id, 1)).toBeNull();
    expect(await api.triage("reviewer-1", receipt.id, 2)).toEqual({ status: "triaged" });
    expect(await api.evidence("reviewer-1", receipt.id, 3)).toEqual({
      category: "spam",
      context: "Synthetic example",
      status: "triaged",
    });
    expect(await api.evidence("reviewer-1", receipt.id, 100)).toBeNull();
    await api.unblock(a, b);
    await api.unblock(a, b);
    expect(await api.pairClear(a, b)).toBe(1);
    await api.freeze(a, 1);
    await api.freeze(a, 1);
    expect(await api.settings(a)).toBeNull();
    expect(await api.save(a, 1, { ...change, version: 3 })).toBeNull();
    expect(await api.pairClear(a, b)).toBeNull();
    expect(
      await db.prepare("SELECT state,epoch FROM fixture_identity WHERE id=?").bind(a).first(),
    ).toEqual({ state: "deletion_pending", epoch: 2 });
    await api.cleanup(a);
    await api.cleanup(a);
    expect(
      await db.prepare("SELECT step FROM fixture_cleanup WHERE owner=?").bind(a).first("step"),
    ).toBe(1);
    expect(await api.settings(b)).toMatchObject({ revision: 1 });
    expect(await api.evidence("reviewer-1", receipt.id, 4)).toBeTruthy();
    expect(await db.prepare("PRAGMA foreign_key_check").raw()).toEqual([]);
  } finally {
    await mf.dispose();
  }
}, 60000);
test("shared budget is atomic and expires without affecting an unrelated account", async () => {
  const mf = runtime();
  try {
    const db = await mf.getD1Database("DB");
    await migrate(db, 3);
    const api = identityHarness(db);
    const attempts = await Promise.all(Array.from({ length: 10 }, () => api.consume(42, 10)));
    expect(attempts.filter(Boolean)).toHaveLength(5);
    expect(await api.consume(19, 11)).toBe(1);
    expect(await api.consume(42, 60010)).toBe(1);
  } finally {
    await mf.dispose();
  }
}, 30000);
