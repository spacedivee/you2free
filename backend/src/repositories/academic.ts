import { z } from "zod";
import { academic, emptyAcademic, transition } from "../../../shared/academic";
import { Rejection, readJson } from "../middleware/problem";
export async function timetable(db: D1Database, owner: string, req: Request) {
  const row = await db
    .prepare("SELECT payload,operation FROM preview_academic WHERE owner=?")
    .bind(owner)
    .first<{ payload: string; operation: string }>();
  const current = row ? academic.parse(JSON.parse(row.payload)) : emptyAcademic();
  if (req.method === "GET") return current;
  if (req.method !== "PUT") throw new Rejection("method_not_allowed");
  const { operation, draft } = z
    .strictObject({ operation: z.uuid(), draft: academic })
    .parse(await readJson(req, 256000));
  if (operation === row?.operation) {
    if (
      current.version !== draft.version + 1 ||
      JSON.stringify(current.terms) !== JSON.stringify(draft.terms)
    )
      throw new Rejection("conflict");
    return current;
  }
  if (draft.version !== current.version) throw new Rejection("stale");
  let next: ReturnType<typeof transition>;
  try {
    next = transition(current, draft);
  } catch {
    throw new Rejection("invalid");
  }
  const [result] = await db.batch([
    db
      .prepare(
        "INSERT INTO preview_academic(owner,version,payload,operation,updated) VALUES (?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET payload=excluded.payload, version=excluded.version,operation=excluded.operation,updated=excluded.updated WHERE preview_academic.version=?",
      )
      .bind(owner, next.version, JSON.stringify(next), operation, Date.now(), current.version),
    db
      .prepare(
        "INSERT INTO preview_revision(owner,revision) SELECT ?,1 WHERE changes()=1 ON CONFLICT(owner) DO UPDATE SET revision=revision+1",
      )
      .bind(owner),
  ]);
  if (!result.meta.changes) throw new Rejection("stale");
  return next;
}
