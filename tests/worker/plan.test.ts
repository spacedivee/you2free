import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { pageArgs, pageSql } from "../fixture/page";
import { runtime, seed, setup } from "../support/storage";

test("list plan and usage budget", async () => {
  const mf = runtime();
  try {
    const db = await setup(mf);
    let size = 0;
    const measurements = [];
    for (const n of [100, 1000, 5000]) {
      const write = await seed(db, n - size, size);
      size = n;
      const args = pageArgs("alpha", { from: 0, to: 500000, sort: "start", limit: 50 });
      const plan = await db
        .prepare("EXPLAIN QUERY PLAN " + pageSql)
        .bind(...args)
        .raw();
      expect(JSON.stringify(plan)).toContain("fixture_range");
      const start = performance.now();
      const { results, meta } = await db
        .prepare(pageSql)
        .bind(...args)
        .all();
      const ms = performance.now() - start;
      const lastArgs = pageArgs("alpha", {
        from: 0,
        to: 500000,
        sort: "start",
        limit: 50,
        after: {
          v: 1,
          sort: "start",
          from: 0,
          to: 500000,
          start: (n - 51) * 100,
          id: "00000000-0000-4000-8000-" + String(n - 51).padStart(12, "0"),
        },
      });
      const last = await db
        .prepare(pageSql)
        .bind(...lastArgs)
        .all();
      expect(last.results).toHaveLength(50);
      expect(last.meta.rows_read).toBeLessThanOrEqual(2000);
      const bytes = Buffer.byteLength(JSON.stringify(results.slice(0, 50)));
      measurements.push(
        JSON.stringify({
          size,
          plan,
          reads: meta.rows_read,
          lastPage: last.meta.rows_read,
          writes: write.rows_written,
          bytes,
          ms,
        }),
      );
      expect(results).toHaveLength(51);
      expect(meta.rows_read).toBeLessThanOrEqual(2000);
      expect(bytes).toBeLessThan(32768);
    }
    writeFileSync("dist/test-only/measurements.jsonl", measurements.join("\n") + "\n");
  } finally {
    await mf.dispose();
  }
}, 60000);
