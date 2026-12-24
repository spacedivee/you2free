// A policy check on authoritative server rows after a future adapter verifies the cookie.
// This does not authenticate a user or issue a session.
import { z } from "zod";

const time = z.int().nonnegative();
const row = z.strictObject({
  environment: z.enum(["local", "staging"]),
  owner: z.string().min(1),
  subject: z.string().min(1),
  state: z.literal("active"),
  sessionEpoch: z.int().positive(),
  currentEpoch: z.int().positive(),
  issued: time,
  lastSeen: time,
  lastProof: time,
  revoked: z.null(),
});
const day = 86400000;
export function assessSession(record: unknown, environment: "local" | "staging", now: number) {
  const parsed = row.safeParse(record);
  if (!parsed.success || !Number.isSafeInteger(now)) return null;
  const s = parsed.data;
  if (
    s.environment !== environment ||
    s.owner !== s.subject ||
    s.sessionEpoch !== s.currentEpoch ||
    s.issued > s.lastSeen ||
    s.lastSeen > now ||
    s.lastProof < s.issued ||
    s.lastProof > now ||
    now - s.issued >= 30 * day ||
    now - s.lastSeen >= 7 * day
  )
    return null;
  return Object.freeze({ id: s.owner, recent: now - s.lastProof < 600000 });
}
