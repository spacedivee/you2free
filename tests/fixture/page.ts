import { type Range, windowMs } from "./contracts";
export const select = "id,label,start_at_ms AS start,end_at_ms AS end,version";
export const pageSql = `SELECT ${select} FROM fixture_item WHERE owner_id=? AND start_at_ms>? AND start_at_ms<? AND end_at_ms>? AND (start_at_ms,id)>(?,?) ORDER BY start_at_ms,id LIMIT ?`;
export function pageArgs(owner: string, r: Range) {
  return [
    owner,
    r.after ? r.after.start - 1 : r.from - windowMs,
    r.to,
    r.from,
    r.after?.start ?? -1,
    r.after?.id ?? "",
    r.limit + 1,
  ];
}
