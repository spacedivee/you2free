import { expect, test } from "vitest";
import { assessSession } from "../../backend/src/services/session-policy";

const day = 86400000;
const a = {
  owner: "a",
  subject: "a",
  state: "active",
  sessionEpoch: 1,
  currentEpoch: 1,
  environment: "local",
  issued: 0,
  lastSeen: 0,
  lastProof: 0,
  revoked: null,
};
test("session facts expire at the earliest deadline and stale proof cannot authorize sensitive actions", () => {
  expect(assessSession(a, "local", 599999)).toEqual({ id: "a", recent: true });
  expect(assessSession(a, "local", 600000)).toEqual({ id: "a", recent: false });
  expect(assessSession(a, "local", 7 * day)).toBeNull();
  expect(assessSession({ ...a, lastSeen: 29 * day }, "local", 30 * day)).toBeNull();
  expect(assessSession(a, "staging", 10)).toBeNull();
  for (const change of [
    { state: "suspended" },
    { state: "deletion_pending" },
    { subject: "b" },
    { lastSeen: 11 },
    { revoked: 0 },
    { revoked: undefined },
    { currentEpoch: 2 },
  ])
    expect(assessSession({ ...a, ...change }, "local", 10)).toBeNull();
});
test("individual revocation and account epoch have different scopes", () => {
  const b = { ...a, issued: 1, lastSeen: 1, lastProof: 1 };
  expect(assessSession({ ...a, revoked: 2 }, "local", 3)).toBeNull();
  expect(assessSession(b, "local", 3)).toEqual({ id: "a", recent: true });
  for (const device of [a, b])
    expect(assessSession({ ...device, currentEpoch: 2 }, "local", 3)).toBeNull();
});
