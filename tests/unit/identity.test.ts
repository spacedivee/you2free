import { expect, test } from "vitest";
import { trustedWrite } from "../../backend/src/middleware/origin";
import { verifyChallenge } from "../../backend/src/services/challenge";
import { acceptsPassword, handle, privacyChange } from "../../backend/src/services/identity-input";
import {
  type Actor,
  actions,
  decide,
  type Facts,
  intervalProjection,
} from "../../backend/src/services/policy";

test("canonical handles and bounded Unicode enrollment", () => {
  expect(handle.parse("Alpha_24")).toEqual({ key: "alpha_24", display: "Alpha_24" });
  for (const bad of ["aa", " Admin", "AdMiN", "a.b", "école", "a".repeat(25), "name\n"])
    expect(handle.safeParse(bad).success).toBe(false);
  const blocked = new Set(["z".repeat(15)]);
  for (const bad of [
    "a".repeat(14),
    "x".repeat(129),
    "z".repeat(15),
    "x".repeat(15) + "\ud800",
    123,
  ])
    expect(acceptsPassword(bad, blocked)).toBe(false);
  expect(acceptsPassword(" " + "a".repeat(14), blocked)).toBe(true);
  expect(acceptsPassword("🙂".repeat(128), blocked)).toBe(true);
  expect(acceptsPassword("a".repeat(24), new Set())).toBe(false);
  expect(
    privacyChange.safeParse({ version: 1, shareWithFriends: false, discoverable: true, owner: "b" })
      .success,
  ).toBe(false);
});
const member: Actor = { id: "a", state: "active", onboarded: true, recent: true, kind: "member" };
const facts: Facts = {
  owner: "a",
  state: "active",
  friend: false,
  blocked: false,
  sharing: false,
  bothOptedIn: false,
  match: false,
  eligibilityApproved: false,
  assignedReviewer: "r",
};
const friend = {
  ...facts,
  owner: "b",
  friend: true,
  sharing: true,
  bothOptedIn: true,
  match: true,
  eligibilityApproved: true,
};
const reviewer: Actor = { ...member, id: "r", kind: "reviewer" };
const matrix: [string, Actor | null, Facts, string[]][] = [
  ["self", member, facts, ["settings", "deletion", "privateDetail", "reportReceipt"]],
  ["other", member, { ...facts, owner: "b" }, []],
  ["friend", member, friend, ["availability", "discovery", "contact"]],
  ["blocked", member, { ...friend, blocked: true }, []],
  ["opt out", member, { ...friend, sharing: false, bothOptedIn: false }, ["contact"]],
  ["pending setup", { ...member, onboarded: false }, facts, ["settings", "deletion"]],
  [
    "stale proof",
    { ...member, recent: false },
    facts,
    ["settings", "privateDetail", "reportReceipt"],
  ],
  ["suspended", { ...member, state: "suspended" }, facts, []],
  ["deleted", member, { ...friend, state: "deleted" }, []],
  ["frozen", { ...member, state: "deletion_pending" }, facts, []],
  ["expired", null, facts, []],
  ["assigned", reviewer, facts, ["review"]],
  ["unassigned", { ...reviewer, id: "other" }, facts, []],
];
test.each(matrix)("%s permissions", (name, actor, resource, allowed) => {
  expect(
    actions.filter((action) => decide(actor, action, resource).allow),
    name,
  ).toEqual(allowed);
});
test("derived projection cannot expose private attributes or treat denial as empty", () => {
  const items = [{ start: 1, end: 8, room: "private", label: "private" }];
  expect(intervalProjection(member, friend, items, 2, 6)).toEqual([{ start: 2, end: 6 }]);
  expect(intervalProjection(member, { ...friend, blocked: true }, items, 2, 6)).toBeNull();
  expect(intervalProjection(member, friend, items, 0, 93 * 86400000)).toBeNull();
});
test("state changes require a trusted HTTPS origin and JSON", () => {
  const origin = "https://test.invalid";
  const write = (source: string, site: string, media = "application/json") =>
    trustedWrite(
      new Request(origin + "/endpoint", {
        method: "POST",
        headers: { Origin: source, "Sec-Fetch-Site": site, "Content-Type": media },
      }),
      origin,
    );
  expect(write(origin, "same-origin")).toBe(true);
  expect(write("https://other.invalid", "same-origin")).toBe(false);
  expect(write(origin, "cross-site")).toBe(false);
  expect(write(origin, "same-origin", "text/plain")).toBe(false);
});
test("challenge adapter checks action, host, expiry, replay and outages without network", async () => {
  const config = { secret: "synthetic", hostname: "fixture.invalid", action: "register" } as const;
  const ok = {
    hostname: config.hostname,
    action: config.action,
    success: true,
    challenge_ts: new Date(0).toISOString(),
  };
  function verify(result: object, now = 1000, token = "synthetic") {
    return verifyChallenge(config, token, async () => Response.json(result), now);
  }
  expect(await verify(ok)).toBe("verified");
  for (const failure of [
    { success: false, "error-codes": ["timeout-or-duplicate"] },
    { hostname: "other.invalid" },
    { action: "login" },
    { challenge_ts: "invalid" },
  ])
    expect(await verify({ ...ok, ...failure })).toBe("denied");
  expect(await verify(ok, 300000)).toBe("denied");
  expect(await verify(ok, 1, "")).toBe("denied");
  expect(await verify(ok, 1, "a".repeat(2049))).toBe("denied");
  expect(
    await verifyChallenge(config, "synthetic", async () => {
      throw Error("timeout");
    }),
  ).toBe("unavailable");
});
