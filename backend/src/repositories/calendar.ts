import { academic, projectAcademic } from "../../../shared/academic";
import {
  add,
  change,
  type RecordItem,
  range,
  resolveCalendar,
  update,
  type WindowRange,
} from "../../../shared/calendar";
import { letters, sharedRecords } from "../../../shared/events";
import { type Demo, demo } from "../../../shared/social";
import { Rejection, readJson } from "../middleware/problem";
export async function calendarRange(db: D1Database, owner: string, r: WindowRange, network?: Demo) {
  const [rev, rows, terms, social] = await db.batch<{ revision: number; payload: string }>([
    db.prepare("SELECT revision FROM preview_revision WHERE owner=?").bind(owner),
    db
      .prepare(
        "SELECT payload FROM preview_event WHERE owner=? AND payload IS NOT NULL AND last_day>=? AND first_day<? LIMIT 251",
      )
      .bind(owner, add(r.start, -3), add(r.end, 3)),
    db.prepare("SELECT payload FROM preview_academic WHERE owner=?").bind(owner),
    db.prepare("SELECT payload FROM preview_social WHERE owner=?").bind(owner),
  ]);
  if (rows.results.length > 250) throw new Rejection("too_large");
  const records = rows.results.map((x) => JSON.parse(String(x.payload)) as RecordItem);
  if (terms.results[0])
    records.push(...projectAcademic(academic.parse(JSON.parse(terms.results[0].payload)), r));
  const state: Demo =
    network ?? (social.results[0] ? JSON.parse(social.results[0].payload) : demo());
  records.push(...sharedRecords(letters(state, state.actor, Date.now())));
  const result = resolveCalendar(records, r, Number(rev.results[0]?.revision ?? 0));
  if (JSON.stringify(result).length > 1500000) throw new Rejection("too_large");
  return result;
}
export async function calendar(db: D1Database, owner: string, req: Request, network?: Demo) {
  if (req.method === "GET")
    return calendarRange(
      db,
      owner,
      range.parse(Object.fromEntries(new URL(req.url).searchParams)),
      network,
    );
  if (req.method !== "POST") throw new Rejection("method_not_allowed");
  const c = change.parse(await readJson(req, 16384));
  const row = await db
    .prepare("SELECT digest,version,payload FROM preview_event WHERE owner=? AND id=?")
    .bind(owner, c.id)
    .first<{ digest: string; version: number; payload: string | null }>();
  const digest = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(c))),
    ),
  ).join(".");
  if (!c.version && row) {
    if (row.digest !== digest) throw new Rejection("conflict");
    return { ok: true };
  }
  if ((row?.version ?? 0) !== c.version || row?.payload === null) throw new Rejection("stale");
  let value: RecordItem | null;
  try {
    value = update(row?.payload ? JSON.parse(row.payload) : undefined, c);
  } catch {
    throw new Rejection("invalid");
  }
  const base = value?.base;
  const moves = Object.values(value?.exceptions ?? {});
  const first = [base?.start ?? "", ...moves.map((x) => x?.start ?? "9999")].sort()[0];
  const last = [
    base?.rule ? (base.rule.until ? add(base.rule.until, 31) : "9999") : (base?.end ?? ""),
    ...moves.map((x) => x?.end ?? ""),
  ]
    .sort()
    .at(-1);
  const payload = value ? JSON.stringify(value) : null;
  const stmt = row
    ? db
        .prepare(
          "UPDATE preview_event SET payload=?,first_day=?,last_day=?,version=version+1 WHERE owner=? AND id=? AND version=? AND payload IS NOT NULL",
        )
        .bind(payload, first, last, owner, c.id, c.version)
    : db
        .prepare(
          "INSERT OR IGNORE INTO preview_event(owner,id,version,digest,first_day,last_day,payload) VALUES(?,?,1,?,?,?,?)",
        )
        .bind(owner, c.id, digest, first, last, payload);
  const [write] = await db.batch<{ revision: number; payload: string }>([
    stmt,
    db
      .prepare(
        "INSERT INTO preview_revision(owner,revision) SELECT ?,1 WHERE changes()=1 ON CONFLICT(owner) DO UPDATE SET revision=revision+1",
      )
      .bind(owner),
  ]);
  if (!write.meta.changes) throw new Rejection("stale");
  return { ok: true };
}
