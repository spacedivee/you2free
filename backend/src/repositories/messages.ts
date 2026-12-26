import { action, dayMs, edges, empty, permitted, response } from "../../../shared/messages";
import { type Demo, demo } from "../../../shared/social";
import { Rejection, readJson } from "../middleware/problem";

export async function messages(db: D1Database, owner: string, req: Request, network?: Demo) {
  const q = action.parse(await readJson(req, 16384));
  const row = network
    ? null
    : await db
        .prepare("SELECT payload FROM preview_social WHERE owner=?")
        .bind(owner)
        .first<{ payload: string }>();
  const s: Demo = network ?? (row ? JSON.parse(row.payload) : demo());
  if (!permitted(s, q)) throw new Rejection("not_found");
  const a = s.actor,
    now = Date.now();
  // Recheck the same authorization snapshot inside every mutation and read.
  const guard =
    "EXISTS(SELECT 1 FROM preview_viewer v LEFT JOIN preview_social s ON s.owner=v.id WHERE v.id=? AND v.expires>? AND (v.completed IS NOT NULL OR v.id='network') AND COALESCE(s.version,0)=?)";
  const guarded = (sql: string, ...args: (string | number)[]) =>
    db.prepare(sql + " AND " + guard).bind(...args, owner, now, s.revision);
  const statements = [guarded("SELECT 1 WHERE 1")];
  const result = empty(now);
  if (q.kind === "counts") {
    statements.push(
      db
        .prepare(
          "SELECT edge,sender,count(*) AS total,min(expires) AS deadline FROM preview_dm WHERE owner=? AND recipient=? AND seen IS NULL AND expires>? AND " +
            guard +
            " GROUP BY edge,sender",
        )
        .bind(owner, a, now, owner, now, s.revision),
    );
  } else if (q.kind === "history") {
    statements.push(
      db
        .prepare(
          "SELECT seq,id,sender,body,sent,seen,expires FROM preview_dm WHERE owner=? AND edge=? AND seq<? AND expires>? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) AND " +
            guard +
            " ORDER BY seq DESC LIMIT 51",
        )
        .bind(
          owner,
          q.edge,
          q.before ?? Number.MAX_SAFE_INTEGER,
          now,
          a,
          q.peer,
          q.peer,
          a,
          owner,
          now,
          s.revision,
        ),
    );
  } else if (q.kind === "seen") {
    statements.push(
      guarded(
        `UPDATE preview_dm SET seen=?,expires=? WHERE owner=? AND edge=? AND sender=? AND recipient=? AND seen IS NULL AND sent<=? AND expires>? AND id IN (${q.ids.map(() => "?").join(",")})`,
        now,
        now + dayMs,
        owner,
        q.edge,
        q.peer,
        a,
        now,
        now,
        ...q.ids,
      ),
    );
  } else {
    statements.push(
      guarded(
        "INSERT OR IGNORE INTO preview_dm(owner,edge,sender,recipient,id,body,sent,expires) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM preview_dm WHERE owner=? AND sender=? AND sent>?)<20 AND (SELECT count(*) FROM preview_dm WHERE owner=? AND sender=?)<500",
        owner,
        q.edge,
        a,
        q.peer,
        q.id,
        q.body,
        now,
        now + 30 * dayMs,
        owner,
        a,
        now - 60000,
        owner,
        a,
      ),
    );
    statements.push(
      guarded(
        "SELECT (edge=? AND recipient=? AND body=? AND expires>?) AS matches FROM preview_dm WHERE owner=? AND sender=? AND id=?",
        q.edge,
        q.peer,
        q.body,
        now,
        owner,
        a,
        q.id,
      ),
    );
  }
  statements.push(
    db
      .prepare(
        "DELETE FROM preview_dm WHERE seq IN (SELECT seq FROM preview_dm WHERE expires<=? ORDER BY expires LIMIT 50)",
      )
      .bind(now),
  );
  statements.push(
    db
      .prepare(
        "DELETE FROM preview_dm WHERE seq IN (SELECT m.seq FROM preview_viewer v JOIN preview_dm m ON m.owner=v.id WHERE v.expires<=? LIMIT 50)",
      )
      .bind(now),
  );
  const [check, data, receipt] = await db.batch<Record<string, unknown>>(statements);
  if (!check.results.length) throw new Rejection("not_found");
  if (q.kind === "send") {
    if (!receipt.results.length) throw new Rejection("rate_limited");
    if (!receipt.results[0].matches) throw new Rejection("conflict");
  } else if (q.kind === "counts") {
    const allowed = edges(s);
    for (const r of data.results)
      if (allowed.some((x) => x.peer === r.sender && x.edge === r.edge)) {
        result.counts[String(r.sender)] = Number(r.total);
        result.next = Math.min(result.next ?? Infinity, Number(r.deadline));
      }
  } else if (q.kind === "history") {
    return response.parse({
      ...result,
      more: data.results.length > 50,
      rows: data.results.slice(0, 50).reverse(),
    });
  }
  return result;
}
