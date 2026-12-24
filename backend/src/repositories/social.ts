import { applySocial, type Demo, demo, envelope, project } from "../../../shared/social";
import { Rejection, readJson } from "../middleware/problem";
// One private simulation per local guest. Neither a role change nor a command selects a D1 owner.
export async function social(db: D1Database, owner: string, req: Request) {
  const row = await db
    .prepare("SELECT payload,operation FROM preview_social WHERE owner=?")
    .bind(owner)
    .first<{ payload: string; operation: string }>();
  const current: Demo = row ? JSON.parse(row.payload) : demo();
  const now = Date.now();
  if (req.method === "GET") return project(current, now);
  if (req.method !== "POST") throw new Rejection("method_not_allowed");
  const input = envelope.parse(await readJson(req, 16384));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(input)),
  );
  const operation = input.operation + ":" + Array.from(new Uint8Array(digest)).join(".");
  if (operation === row?.operation) return project(current, now);
  if (row?.operation.startsWith(input.operation + ":")) throw new Rejection("conflict");
  if (current.revision !== input.revision) throw new Rejection("stale");
  let next: Demo;
  try {
    next = applySocial(current, input, now);
  } catch (err) {
    throw new Rejection(
      err instanceof Error && err.message === "Limited" ? "rate_limited" : "invalid",
    );
  }
  const transition = db
    .prepare(
      "INSERT INTO preview_social(owner,version,payload,operation,updated) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET version=excluded.version,payload=excluded.payload,operation=excluded.operation,updated=excluded.updated WHERE preview_social.version=?",
    )
    .bind(owner, next.revision, JSON.stringify(next), operation, now, current.revision);
  const statements = [transition];
  if (input.command.action === "block" || input.command.action === "remove") {
    const edge = current.edges[[current.actor, input.command.who ?? ""].sort().join("|")];
    if (edge)
      statements.push(
        db
          .prepare("DELETE FROM preview_dm WHERE changes()=1 AND owner=? AND edge=?")
          .bind(owner, edge.id),
      );
  }
  const [write] = await db.batch(statements);
  if (!write.meta.changes) throw new Rejection("stale");
  return project(next, now);
}
