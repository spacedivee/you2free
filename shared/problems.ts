import { z } from "zod";
export const errors = {
  malformed: [400, "Invalid request"],
  unauthenticated: [401, "Sign in required"],
  forbidden: [403, "Access denied"],
  not_found: [404, "Not found"],
  method_not_allowed: [405, "Method not allowed"],
  conflict: [409, "Operation key already used"],
  stale: [412, "Reload before editing"],
  too_large: [413, "Request too large"],
  media_type: [415, "JSON required"],
  invalid: [422, "Check the supplied fields"],
  rate_limited: [429, "Too many requests"],
  internal_error: [500, "Request failed"],
  unavailable: [503, "Service unavailable"],
} as const;
export type Code = keyof typeof errors;
export const problem = z.object({
  type: z.string(),
  status: z.number(),
  title: z.string(),
  code: z.enum(Object.keys(errors) as [Code, ...Code[]]),
  requestId: z.uuid(),
  detail: z.string(),
});
