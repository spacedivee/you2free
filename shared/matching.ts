import { type Academic, evidence, occurs, zoneOf } from "./academic";
import { add, date } from "./calendar";

type Signal = { course: string; code: string; section: string; dates: Set<string> };
const normalize = (v: string) => v.trim().normalize("NFC").toUpperCase();
// Index by conservative Phase 6 room, term and local-time keys. No titles enter the index.
function signals(a: Academic, day: string) {
  const index = new Map<string, Signal[]>();
  let remaining = 96;
  for (const t of a.terms)
    for (const c of t.courses)
      for (const m of c.meetings) {
        const e = evidence(t, m, true, day);
        if (!e) continue;
        if (--remaining < 0) return null;
        const key = JSON.stringify([
          e.school,
          e.campus,
          e.term,
          zoneOf(t),
          e.normalizer,
          e.room,
          e.weekday,
          e.from,
          e.to,
        ]);
        const dates = new Set<string>();
        const first = add(day, (e.weekday - date(day).dayOfWeek + 7) % 7);
        for (let d = first, week = 0; week < 9 && d < e.end; week++, d = add(d, 7)) {
          if (occurs(t, m, d) && !(d in m.changes)) dates.add(d);
        }
        if (dates.size < 2) continue;
        const entries = index.get(key) ?? [];
        entries.push({
          course: c.id,
          dates,
          code: normalize(c.code),
          section: normalize(c.section),
        });
        index.set(key, entries);
      }
  // Collapse duplicate class rows even when both copies include the same lecture and lab.
  const keys = new Map<string, Set<string>>();
  for (const [signature, entries] of index)
    for (const entry of entries) {
      const seen = keys.get(entry.course) ?? new Set<string>();
      seen.add(signature);
      keys.set(entry.course, seen);
    }
  for (const entries of index.values())
    for (const entry of entries) {
      entry.course = JSON.stringify([...(keys.get(entry.course) ?? [])].sort());
    }
  return index;
}
export type Eligibility = {
  active: boolean;
  visible: boolean;
  discovery: boolean;
  approved: boolean;
};
export function compatible(
  a: Academic,
  b: Academic,
  viewer: Eligibility,
  other: Eligibility,
  day: string,
  cohort = false,
) {
  if (!cohort || ![viewer, other].every((x) => x.active && x.visible && x.discovery && x.approved))
    return 0;
  const left = signals(a, day),
    right = signals(b, day);
  if (!left || !right) return 0;
  const seenA = new Set<string>(),
    seenB = new Set<string>();
  let remaining = 512;
  for (const key of [...left.keys()].sort()) {
    const rhs = right.get(key);
    if (!rhs) continue;
    pairs: for (const x of left.get(key) ?? [])
      for (const y of rhs) {
        if (--remaining < 0) return 0;
        if (seenA.has(x.course) || seenB.has(y.course)) continue;
        if (
          (x.code && y.code && x.code !== y.code) ||
          (x.section && y.section && x.section !== y.section)
        )
          continue;
        if ([...x.dates].filter((d) => y.dates.has(d)).length < 2) continue;
        seenA.add(x.course);
        seenB.add(y.course);
        break pairs;
      }
    if (seenA.size >= 3) break;
  }
  return seenA.size;
}
