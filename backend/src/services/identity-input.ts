import { z } from "zod";

const reserved = new Set([
  "admin",
  "administrator",
  "moderator",
  "support",
  "security",
  "system",
  "youfree",
  "root",
  "help",
  "api",
]);
export const handle = z
  .string()
  .regex(/^[A-Za-z0-9_]{3,24}$/)
  .transform((display) => ({ display, key: display.toLowerCase() }))
  .refine((value) => !reserved.has(value.key));

// Enrollment only. The caller must supply the reviewed local blocklist.
// Never transform a password or include the rejected value in diagnostics.
export function acceptsPassword(value: unknown, blocked: ReadonlySet<string>): boolean {
  if (
    typeof value !== "string" ||
    blocked.size === 0 ||
    value.length > 256 ||
    /\p{Surrogate}/u.test(value)
  )
    return false;
  const count = Array.from(value).length;
  return count >= 15 && count <= 128 && !blocked.has(value);
}

export const privacyChange = z.strictObject({
  version: z.int().positive(),
  discoverable: z.boolean(),
  shareWithFriends: z.boolean(),
});
