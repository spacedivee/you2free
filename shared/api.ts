import { z } from "zod";
export const base = "/api/v1";
export const health = z.object({
  status: z.literal("ok"),
  service: z.literal("you2free"),
  build: z.string().regex(/^(local|[0-9a-f]{40})$/),
});
export const ready = z.object({ status: z.literal("ready") });
