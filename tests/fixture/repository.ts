import { type Input, item, type Range } from "./contracts";
import { pageArgs, pageSql, select } from "./page";
export function items(db: D1Database, owner: string) {
  const find = (id: string) =>
    db.prepare(`SELECT ${select} FROM fixture_item WHERE owner_id=? AND id=?`).bind(owner, id);
  return {
    async findByOwnerAndId(id: string) {
      return item.nullable().parse(await find(id).first());
    },
    async listByOwnerAndRange(r: Range) {
      const { results, meta } = await db
        .prepare(pageSql)
        .bind(...pageArgs(owner, r))
        .all();
      const data = results.slice(0, r.limit).map((row) => item.parse(row));
      const last = data.at(-1);
      const next =
        last && results.length > r.limit
          ? { v: 1, sort: r.sort, from: r.from, to: r.to, start: last.start, id: last.id }
          : null;
      return { data, next, meta };
    },
    async create(key: string, fingerprint: string, values: Input, now: number) {
      const id = crypto.randomUUID();
      // Only this batch's unique candidate can materialize an item. Retained outcomes prevent resurrection after delete.
      const [op, write, record, read] = await db.batch<Record<string, unknown>>([
        db
          .prepare(
            "INSERT INTO fixture_operation VALUES (?,'create',?,?,?,?) ON CONFLICT(owner_id,kind,operation_key) DO NOTHING",
          )
          .bind(owner, key, fingerprint, id, now + 86400000),
        db
          .prepare(
            "INSERT INTO fixture_item SELECT item_id,owner_id,?,?,?,1,?,? FROM fixture_operation WHERE item_id=? AND owner_id=?",
          )
          .bind(values.label, values.start, values.end, now, now, id, owner),
        db
          .prepare(
            "SELECT request_fingerprint,expires_at_ms FROM fixture_operation WHERE owner_id=? AND kind='create' AND operation_key=?",
          )
          .bind(owner, key),
        db
          .prepare(
            `SELECT ${select} FROM fixture_item WHERE owner_id=? AND id=(SELECT item_id FROM fixture_operation WHERE owner_id=? AND kind='create' AND operation_key=?)`,
          )
          .bind(owner, owner, key),
      ]);
      const stored = record.results[0];
      return {
        match: stored.request_fingerprint === fingerprint && Number(stored.expires_at_ms) > now,
        created: op.meta.changes === 1,
        row: read.results[0],
        writes: op.meta.rows_written + write.meta.rows_written,
      };
    },
    async updateIfVersion(id: string, version: number, values: Input, now: number) {
      return db
        .prepare(
          `UPDATE fixture_item SET label=?,start_at_ms=?,end_at_ms=?,version=version+1,updated_at_ms=max(?,updated_at_ms) WHERE id=? AND owner_id=? AND version=? RETURNING ${select}`,
        )
        .bind(values.label, values.start, values.end, now, id, owner, version)
        .first();
    },
    async deleteIfVersion(id: string, version: number) {
      return db
        .prepare("DELETE FROM fixture_item WHERE id=? AND owner_id=? AND version=? RETURNING id")
        .bind(id, owner, version)
        .first();
    },
  };
}
