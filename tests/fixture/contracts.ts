import { z } from "zod";
export const windowMs = 92 * 86400000;
const instant = z.int().min(0).max(8640000000000000);
const fields = {
  label: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .refine((s) => Array.from(s).every((c) => c.charCodeAt(0) >= 32)),
  start: z.number().pipe(instant),
  end: instant,
};
export const input = z
  .strictObject(fields)
  .refine((x) => x.end > x.start && x.end - x.start <= windowMs);
export const item = z.strictObject({ ...fields, id: z.uuid(), version: z.int().positive() });
export const cursor = z.strictObject({
  v: z.literal(1),
  sort: z.literal("start"),
  from: instant,
  to: instant,
  start: instant,
  id: z.uuid(),
});
export const range = z
  .strictObject({
    from: instant,
    to: instant,
    limit: z.int().min(1).max(100).default(50),
    after: cursor.optional(),
    sort: z.literal("start").default("start"),
  })
  .refine(
    (x) =>
      x.to > x.from &&
      x.to - x.from <= windowMs &&
      (!x.after ||
        (x.after.from === x.from &&
          x.after.to === x.to &&
          x.after.start < x.to &&
          x.after.start > x.from - windowMs)),
  );
export const list = z.strictObject({ data: z.array(item), next: cursor.nullable() });
export type Input = z.infer<typeof input>;
export type Range = z.infer<typeof range>;
