import { letters, sharedRecords } from "../../../shared/events";
import { authorize, comparison, fictional, recommend } from "../../../shared/planner";
import { type Demo, demo } from "../../../shared/social";
import { readJson } from "../middleware/problem";
import { calendarRange } from "./calendar";

export async function compare(db: D1Database, owner: string, req: Request, version: number) {
  const q = comparison.parse(await readJson(req, 16384));
  const row = await db
    .prepare("SELECT payload FROM preview_social WHERE owner=?")
    .bind(owner)
    .first<{ payload: string }>();
  const social: Demo = row ? JSON.parse(row.payload) : demo();
  const ids = authorize(social, q);
  if (!ids) return recommend(q, null, [], Date.now());
  const calendar = await calendarRange(db, owner, q.range);
  const parts = [
    calendar.availability,
    ...ids.map((id) => fictional(id, q.range, sharedRecords(letters(social, id, Date.now())))),
  ];
  const result = recommend(q, ids, parts, Date.now());
  const valid = await db
    .prepare(`SELECT 1 FROM preview_viewer v
 LEFT JOIN preview_revision r ON r.owner=v.id
 LEFT JOIN preview_social s ON s.owner=v.id
 WHERE v.id=? AND v.expires>? AND v.version=? AND COALESCE(r.revision,0)=? AND COALESCE(s.version,0)=?`)
    .bind(owner, Date.now(), version, calendar.revision, social.revision)
    .first();
  return valid ? result : recommend(q, null, [], Date.now());
}
