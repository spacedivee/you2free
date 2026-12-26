import { expect, test } from "vitest";
import { evaluate } from "../../scripts/gates.mjs";

const sha = "1".repeat(40);
const gates = Array.from({ length: 7 }, (_, i) => ({
  id: "G" + (i + 1),
  name: "synthetic",
  reason: "fixture",
  revision: sha,
  evidence: "fixture record",
  status: "PASS",
}));
test("75/gates/001 evidence never grants automatic release", () => {
  expect(evaluate(gates, sha, true).decision).toBe("OWNER REVIEW ONLY");
  expect(evaluate(gates, sha, false).decision).toBe("NO-GO");
  expect(evaluate(gates, "2".repeat(40), true).decision).toBe("NO-GO");
});
test("75/gates/002 missing, invalid, stale or duplicate records fail closed", () => {
  for (const patch of [
    { id: "G7" },
    { evidence: " " },
    { revision: undefined },
    ...["FAIL", "NOT RUN", "BLOCKED", "N/A"].map((status) => ({ status })),
  ]) {
    expect(evaluate([{ ...gates[0], ...patch }, ...gates.slice(1)], sha, true).decision).toBe(
      "NO-GO",
    );
  }
  expect(evaluate(gates.slice(0, 6), sha, true).decision).toBe("NO-GO");
});
