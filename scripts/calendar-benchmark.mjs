import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { add, resolveCalendar } from "../shared/calendar.ts";

const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE preview_viewer(id TEXT PRIMARY KEY); INSERT INTO preview_viewer VALUES ('test')",
);
db.exec(readFileSync("database/preview/0002_calendar.sql", "utf8"));
const query =
  "SELECT payload FROM preview_event WHERE owner=? AND payload IS NOT NULL AND last_day>=? AND first_day<? LIMIT 251";
const read = db.prepare(query);
console.log(db.prepare("EXPLAIN QUERY PLAN " + query).all("test", "2027-01-01", "2027-03-04"));
const zone = "America/Toronto";
const start = "2027-01-18";
const insert = db.prepare("INSERT INTO preview_event VALUES ('test',?,1,'test',?,?,?)");
for (const total of [100, 500, 2000]) {
  db.exec("DELETE FROM preview_event");
  for (let i = 0; i < total; i++) {
    const repeat = i < total / 40 + 8 && i < 50;
    const d = repeat ? start : add(start, 80 - i);
    const rule = repeat
      ? { freq: "weekly", interval: 1, weekdays: [1], count: null, until: null }
      : null;
    const base = {
      title: "Fixture",
      start: d,
      end: d,
      from: "09:00",
      to: "10:00",
      zone,
      rule,
      category: "academic.class",
      status: "Busy",
      notes: "",
      location: "",
      startFold: "ask",
      endFold: "ask",
    };
    insert.run(
      String(i),
      d,
      repeat ? "9999" : d,
      JSON.stringify({
        base,
        id: String(i),
        version: 1,
        exceptions: repeat ? { [start]: { start: add(start, 1), end: add(start, 1) } } : {},
      }),
    );
  }
  for (const n of [30, 62]) {
    const end = add(start, n);
    const times = [];
    let samples;
    for (let i = 0; i < 5; i++) {
      const before = performance.now();
      const records = read
        .all("test", add(start, -3), add(end, 3))
        .map((x) => JSON.parse(x.payload));
      const result = resolveCalendar(records, { start, end, zone }, 1);
      samples = {
        total,
        n,
        rowsReturned: records.length,
        slots: result.slots.length,
        bytes: Buffer.byteLength(JSON.stringify(result)),
      };
      times.push(Math.round(performance.now() - before));
    }
    times.sort((a, b) => a - b);
    console.log(JSON.stringify({ ...samples, medianMs: times[2], maxMs: times[4] }));
  }
}
db.close();
