import { expect, test } from "vitest";

// Evidence comes from outside the recovered snapshot. Missing coverage locks the entire projection.
function reconcile(
  snapshot: { id: string; expires: number | null }[],
  evidence: { deleted: string[]; completeThrough: number } | undefined,
  now: number,
) {
  if (!evidence || evidence.completeThrough < now) return { state: "quarantine", rows: [] };
  const blocked = new Set(evidence.deleted);
  return {
    state: "review",
    rows: snapshot.filter(
      (row) => !blocked.has(row.id) && (row.expires === null || row.expires > now),
    ),
  };
}
test("a restored snapshot cannot reopen deleted or expired rows", () => {
  const snapshot = [
    { id: "deleted", expires: null },
    { id: "expired", expires: 12 },
    { id: "retained", expires: 30 },
  ];
  expect(reconcile(snapshot, undefined, 12)).toEqual({ state: "quarantine", rows: [] });
  expect(reconcile(snapshot, { deleted: [], completeThrough: 11 }, 12).rows).toEqual([]);
  expect(reconcile(snapshot, { deleted: ["deleted"], completeThrough: 12 }, 12)).toEqual({
    state: "review",
    rows: [snapshot[2]],
  });
});
