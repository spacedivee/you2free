import { z } from "zod";
import { campus } from "./catalog";
export const steps = ["profile", "academics", "privacy", "preferences", "review"] as const;
export type Step = (typeof steps)[number];
export const labels = {
  profile: "Profile",
  academics: "Student status",
  privacy: "Privacy",
  preferences: "Preferences",
  review: "Review",
};
export const version = z.int().positive();
const name = z
  .string()
  .trim()
  .min(1)
  .refine((s) => Array.from(s).length <= 60 && !/\p{Cc}/u.test(s));
const bio = z
  .string()
  .trim()
  .refine((s) => Array.from(s).length <= 250);
const site = z
  .string()
  .refine((id) => !!campus(id))
  .nullable();
const school = z.enum(["cegep", "none"]);
const privacy = { visible: z.boolean(), sharing: z.boolean(), discovery: z.boolean() };
const timezone = z
  .string()
  .min(1)
  .max(80)
  .refine((s) => {
    try {
      return (
        (s === "UTC" || /^[A-Za-z_]+\/[A-Za-z_+0-9/-]+$/.test(s)) &&
        !!new Intl.DateTimeFormat("en", { timeZone: s })
      );
    } catch {
      return false;
    }
  });
export const edit = z.discriminatedUnion("step", [
  z.strictObject({ step: z.literal("profile"), version, name, bio }),
  z
    .strictObject({ step: z.literal("academics"), version, school, campus: site })
    .refine((s) => s.school === "cegep" || !s.campus),
  z.strictObject({ step: z.literal("privacy"), version, ...privacy }),
  z.strictObject({ step: z.literal("preferences"), version, timezone, notifications: z.boolean() }),
  z.strictObject({
    step: z.literal("review"),
    version,
    profileVersion: version,
    requirements: z.literal(1),
  }),
]);
export type Edit = z.infer<typeof edit>;
export const snapshot = z.strictObject({
  name: name.or(z.literal("")),
  bio,
  avatar: z.uuid().nullable(),
  profileVersion: version,
  version,
  school: school.nullable(),
  campus: site,
  visible: z.boolean().nullable(),
  sharing: z.boolean().nullable(),
  discovery: z.boolean().nullable(),
  timezone: timezone.nullable(),
  notifications: z.boolean().nullable(),
  completed: z.int().nonnegative().nullable(),
  requirements: z.literal(1),
});
export type Snapshot = z.infer<typeof snapshot>;
export const blank = (): Snapshot => ({
  name: "",
  bio: "",
  avatar: null,
  profileVersion: 1,
  version: 1,
  school: null,
  campus: null,
  visible: null,
  sharing: null,
  discovery: null,
  timezone: null,
  notifications: null,
  completed: null,
  requirements: 1,
});
export function nextStep(s: Snapshot): Step | null {
  if (!s.name) return "profile";
  if (!s.school) return "academics";
  if (s.visible === null || s.sharing === null || s.discovery === null) return "privacy";
  if (!s.timezone || s.notifications === null) return "preferences";
  return s.completed === null ? "review" : null;
}
export function allowed(s: Snapshot, step: Step) {
  const missing = nextStep(s);
  return !!missing && steps.indexOf(step) <= steps.indexOf(missing);
}
export function applyEdit(s: Snapshot, change: Edit, now: number): Snapshot | null {
  const { step, version, ...fields } = change;
  if (step === "review") {
    if (s.completed !== null) return s;
    if (
      nextStep(s) !== "review" ||
      s.profileVersion !== change.profileVersion ||
      s.version !== version
    )
      return null;
    return { ...s, completed: now, version: version + 1 };
  }
  if (step === "profile")
    return version === s.profileVersion ? { ...s, ...fields, profileVersion: version + 1 } : null;
  return s.version === version ? { ...s, ...fields, version: version + 1 } : null;
}
