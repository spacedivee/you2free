import { readdirSync, readFileSync } from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
export function runtime() {
  return new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "dist/test-only/worker.js",
      compatibilityDate: "2026-12-17",
      d1Databases: ["DB"],
    }),
  );
}
export type Store = Awaited<ReturnType<Miniflare["getD1Database"]>>;
export async function migrate(db: Store, through = 2) {
  await db.prepare("CREATE TABLE IF NOT EXISTS applied(name TEXT PRIMARY KEY)").run();
  for (const name of readdirSync("database/test-only").sort().slice(0, through)) {
    if (await db.prepare("SELECT name FROM applied WHERE name=?").bind(name).first()) continue;
    const statements = readFileSync("database/test-only/" + name, "utf8")
      .split(";")
      .filter((sql) => sql.trim())
      .map((sql) => db.prepare(sql));
    await db.batch([...statements, db.prepare("INSERT INTO applied VALUES (?)").bind(name)]);
  }
}
export async function setup(mf: Miniflare) {
  const db = await mf.getD1Database("DB");
  await migrate(db);
  await db.prepare("INSERT INTO fixture_owner VALUES ('alpha','Alpha'),('beta','Beta')").run();
  return db;
}
export async function seed(db: Store, count: number, start = 0) {
  const meta = await db
    .prepare(
      "WITH RECURSIVE nums(i) AS (SELECT ? UNION ALL SELECT i+1 FROM nums WHERE i<?) INSERT INTO fixture_item SELECT printf('00000000-0000-4000-8000-%012d',i),'alpha','Sample',i*100,i*100+100,1,0,0 FROM nums",
    )
    .bind(start, start + count - 1)
    .run();
  return meta.meta;
}
