import { expect, test } from "vitest";
import { resolve } from "../../frontend/src/app/routes";
import { applyEdit, blank, edit, nextStep } from "../../shared/setup";

test("incomplete setup cannot be skipped, explicit declines count", () => {
  const s = blank();
  for (const path of [
    "/",
    "/profile/edit",
    "/settings/privacy",
    "/messages",
    "/inbox",
    "/groups",
    "/classmates",
    "/friends",
    "/onboarding/review",
  ])
    expect(resolve(path, s).path).toBe("/onboarding/profile");
  const review = { step: "review", requirements: 1, version: 1, profileVersion: 1 } as const;
  expect(applyEdit(s, review, 5)).toBeNull();
  Object.assign(s, {
    name: "A",
    school: "cegep",
    visible: false,
    sharing: false,
    timezone: "UTC",
    notifications: false,
  });
  expect(nextStep(s)).toBe("privacy");
  s.discovery = false;
  expect(nextStep(s)).toBe("review");
  expect(applyEdit(s, { ...review, profileVersion: 2 }, 5)).toBeNull();
  const done = applyEdit(s, review, 5);
  if (!done) throw Error();
  expect(applyEdit(done, review, 6)).toEqual(done);
  expect(resolve("/onboarding/profile", done).path).toBe("/");
  expect(resolve("/messages", done).id).toBe("messages");
  expect(resolve("/login", done).title).toBe("Not available yet");
  expect(resolve("/unknown", done).title).toBe("Page not found");
});
test("validate Unicode, timezone and explicit choices", () => {
  const profile = { step: "profile", version: 1, name: "🌞".repeat(60), bio: "x".repeat(250) };
  expect(edit.safeParse(profile).success).toBe(true);
  for (const change of [
    { name: " " },
    { name: profile.name + "a" },
    { bio: profile.bio + "a" },
    { id: 1 },
  ])
    expect(edit.safeParse({ ...profile, ...change }).success).toBe(false);
  expect(
    edit.safeParse({ step: "preferences", version: 1, timezone: "Mars/Test", notifications: true })
      .success,
  ).toBe(false);
  expect(
    edit.safeParse({ step: "privacy", version: 1, visible: true, sharing: false }).success,
  ).toBe(false);
});
