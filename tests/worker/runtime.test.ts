import { readdirSync, readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { expect, test } from "vitest";

test("isolated Worker and D1 recovery", async () => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "dist/worker/index.js",
      compatibilityDate: "2026-12-17",
      bindings: { BUILD: "local", TARGET: "local" },
      d1Databases: ["DB"],
      ratelimits: { READY_LIMIT: { namespace_id: "79124", simple: { limit: 60, period: 60 } } },
    }),
  );
  try {
    const get = (route = "ready", method = "GET") =>
      mf.dispatchFetch("http://localhost/api/v1/" + route, { method });
    expect((await get("health")).status).toBe(200);
    const failed = await get();
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({
      status: "unavailable",
      requestId: failed.headers.get("x-request-id"),
    });
    expect(failed.headers.get("cache-control")).toBe("no-store");
    const wrong = await get("ready", "POST");
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get("allow")).toBe("GET");
    expect((await get("other")).status).toBe(404);
    const db = await mf.getD1Database("DB");
    for (const file of readdirSync("database/migrations").sort()) {
      const sql = readFileSync("database/migrations/" + file, "utf8");
      await db.batch(
        sql
          .split(";")
          .filter((x) => x.trim())
          .map((statement) => db.prepare(statement)),
      );
    }
    expect((await get()).status).toBe(503);
    await db.prepare(readFileSync("database/fixtures/local.sql", "utf8")).run();
    expect(await (await get()).json()).toEqual({ status: "ready" });
    const snapshot = await db
      .prepare("SELECT value FROM metadata WHERE key=?")
      .bind("environment")
      .first("value");
    const set = db.prepare("UPDATE metadata SET value=? WHERE key='environment'");
    await set.bind("staging").run();
    expect((await get()).status).toBe(503);
    await set.bind(snapshot).run();
    expect((await get()).status).toBe(200);
    expect(await db.prepare("SELECT key,value FROM metadata ORDER BY key").raw()).toEqual([
      ["environment", "local"],
      ["schema", "1"],
    ]);
  } finally {
    await mf.dispose();
  }
}, 30000);
