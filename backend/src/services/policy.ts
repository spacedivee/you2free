export type State = "active" | "suspended" | "deletion_pending" | "deleted";
export type Actor = Readonly<{
  id: string;
  state: State;
  onboarded: boolean;
  recent: boolean;
  kind: "member" | "reviewer";
}>;
export type Facts = Readonly<{
  owner: string;
  state: State;
  blocked: boolean;
  friend: boolean;
  sharing: boolean;
  bothOptedIn: boolean;
  match: boolean;
  eligibilityApproved: boolean;
  assignedReviewer?: string;
}>;
export const actions = [
  "settings",
  "deletion",
  "privateDetail",
  "availability",
  "discovery",
  "contact",
  "reportReceipt",
  "review",
] as const;
export type Action = (typeof actions)[number];
type Projection = "self" | "intervals" | "limitedProfile" | "contact" | "receipt" | "evidence";
type Decision =
  | { allow: true; projection: Projection }
  | { allow: false; reason: "inactive" | "restricted" | "setup" };
const grant = (projection: Projection): Decision => ({ allow: true, projection });
const deny = (reason: "inactive" | "restricted" | "setup"): Decision => ({ allow: false, reason });
// All inputs must be read from trusted, current state. Never accept relationship facts in a request.
export function decide(actor: Actor | null, action: Action, f: Facts): Decision {
  if (!actor?.id || actor.state !== "active" || !f.owner) return deny("inactive");
  if (actor.kind === "reviewer") {
    return action === "review" && actor.recent === true && actor.id === f.assignedReviewer
      ? grant("evidence")
      : deny("restricted");
  }
  if (actor.kind !== "member" || f.state !== "active") return deny("inactive");
  const self = actor.id === f.owner;
  if (action === "settings" && self) return grant("self");
  if (action === "deletion" && self && actor.recent === true) return grant("self");
  if (actor.onboarded !== true) return deny("setup");
  if (self && action === "privateDetail") return grant("self");
  if (self && action === "reportReceipt") return grant("receipt");
  if (self || f.blocked !== false) return deny("restricted");
  if (action === "availability" && f.friend === true && f.sharing === true)
    return grant("intervals");
  if (
    action === "discovery" &&
    f.bothOptedIn === true &&
    f.match === true &&
    f.eligibilityApproved === true
  )
    return grant("limitedProfile");
  if (action === "contact" && f.friend === true) return grant("contact");
  return deny("restricted");
}
export function intervalProjection(
  actor: Actor | null,
  f: Facts,
  rows: readonly { start: number; end: number }[],
  from: number,
  to: number,
) {
  if (
    !decide(actor, "availability", f).allow ||
    !Number.isSafeInteger(from) ||
    !Number.isSafeInteger(to) ||
    from < 0 ||
    to <= from ||
    to - from > 92 * 86400000 ||
    rows.length > 100
  )
    return null;
  const result = [];
  for (const { start, end } of rows) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start) return null;
    if (start < to && end > from)
      result.push({ start: Math.max(start, from), end: Math.min(end, to) });
  }
  return result;
}
