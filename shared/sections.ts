import { z } from "zod";
export const sectionId = z.enum(["classes", "groups", "planner"]);
export type SectionId = z.infer<typeof sectionId>;
export const sections = z.strictObject({
  version: z.int().nonnegative(),
  enabled: z
    .array(sectionId)
    .max(3)
    .refine((x) => new Set(x).size === x.length),
});
export type Sections = z.infer<typeof sections>;
export const emptySections = (): Sections => ({ version: 0, enabled: [] });
