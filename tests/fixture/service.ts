import { Rejection } from "../../backend/src/middleware/problem";
import { type Input, item } from "./contracts";
import { items } from "./repository";
export function service(db: D1Database, actor: string, now: number) {
  const repo = items(db, actor);
  async function missing(id: string): Promise<never> {
    throw new Rejection((await repo.findByOwnerAndId(id)) ? "stale" : "not_found");
  }
  return {
    find: repo.findByOwnerAndId,
    list: repo.listByOwnerAndRange,
    async create(key: string, values: Input) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify([values.label, values.start, values.end])),
      );
      const fingerprint = Array.from(new Uint8Array(digest), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
      const result = await repo.create(key, fingerprint, values, now);
      if (!result.match) throw new Rejection("conflict");
      if (!result.row) throw new Rejection("not_found");
      return { created: result.created, data: item.parse(result.row) };
    },
    async update(id: string, version: number, values: Input) {
      const row = await repo.updateIfVersion(id, version, values, now);
      if (!row) return missing(id);
      return item.parse(row);
    },
    async remove(id: string, version: number) {
      if (!(await repo.deleteIfVersion(id, version))) return missing(id);
    },
  };
}
