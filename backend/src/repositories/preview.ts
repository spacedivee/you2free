import { type Edit, nextStep, type Snapshot, snapshot } from "../../../shared/setup";
import { Rejection } from "../middleware/problem";
export async function readViewer(db: D1Database, id: string): Promise<Snapshot> {
  const row = await db
    .prepare(
      `SELECT name,bio,profile_version AS profileVersion,avatar,school,(SELECT campus FROM preview_campus WHERE owner=preview_viewer.id) AS campus,visible,sharing,discovery,timezone,notifications,version,requirements,completed FROM preview_viewer WHERE id=? AND expires>?`,
    )
    .bind(id, Date.now())
    .first();
  if (!row) throw new Rejection("unauthenticated");
  for (const key of ["visible", "sharing", "discovery", "notifications"])
    if (row[key] !== null) row[key] = row[key] === 1;
  return snapshot.parse(row);
}
export async function persist(db: D1Database, id: string, c: Edit) {
  const now = Date.now();
  const update = (fields: string, guard: string, ...args: (string | number)[]) =>
    db
      .prepare(
        "UPDATE preview_viewer SET " + fields + ", updated=? WHERE id=? AND expires>? AND " + guard,
      )
      .bind(...args, now, id, now, c.version);
  let stmt: D1PreparedStatement;
  switch (c.step) {
    case "profile":
      stmt = update(
        "name=?,bio=?,profile_version=profile_version+1",
        "profile_version=?",
        c.name,
        c.bio,
      );
      break;
    case "academics":
      stmt = update("school=?,version=version+1", "version=? AND length(name)>0", c.school);
      break;
    case "privacy":
      stmt = update(
        "visible=?,sharing=?,discovery=?,version=version+1",
        "version=? AND school IS NOT NULL",
        Number(c.visible),
        Number(c.sharing),
        Number(c.discovery),
      );
      break;
    case "preferences":
      stmt = update(
        "timezone=?,notifications=?,version=version+1",
        "version=? AND visible IS NOT NULL AND sharing IS NOT NULL AND discovery IS NOT NULL",
        c.timezone,
        Number(c.notifications),
      );
      break;
    case "review":
      stmt = db
        .prepare(
          `UPDATE preview_viewer SET completed=?,updated=?,version=version+1 WHERE id=? AND expires>? AND version=? AND profile_version=? AND requirements=? AND completed IS NULL AND length(name)>0 AND school IS NOT NULL AND visible IS NOT NULL AND sharing IS NOT NULL AND discovery IS NOT NULL AND notifications IS NOT NULL AND timezone IS NOT NULL`,
        )
        .bind(now, now, id, now, c.version, c.profileVersion, c.requirements);
  }
  const result =
    c.step === "academics"
      ? (
          await db.batch([
            stmt,
            db
              .prepare(
                "INSERT INTO preview_campus(owner,campus) SELECT ?,? WHERE changes()=1 ON CONFLICT(owner) DO UPDATE SET campus=excluded.campus",
              )
              .bind(id, c.campus),
          ])
        )[0]
      : await stmt.run();
  const current = await readViewer(db, id);
  if (!result.meta.changes && !(c.step === "review" && !nextStep(current)))
    throw new Rejection("stale");
  return current;
}
