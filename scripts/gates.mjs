import { z } from "zod";

const entry = z.strictObject({
  id: z.string(),
  name: z.string().trim().min(1),
  status: z.enum(["PASS", "FAIL", "BLOCKED", "NOT RUN"]),
  reason: z.string().trim().min(1),
  revision: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .optional(),
  evidence: z.string().trim().min(1).optional(),
});
export function evaluate(gates, revision, verified) {
  const parsed = z.array(entry).length(7).safeParse(gates);
  const blocked = [];
  for (let i = 1; i <= 7; i++) {
    const id = "G" + i;
    const gate = parsed.success ? parsed.data.find((x) => x.id === id) : undefined;
    if (gate?.status !== "PASS" || !gate.evidence || gate.revision !== revision) blocked.push(id);
  }
  return {
    decision: verified === true && !blocked.length ? "OWNER REVIEW ONLY" : "NO-GO",
    blocked,
  };
}
