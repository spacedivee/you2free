import { expect, test } from "vitest";
import { target, validate } from "../../scripts/target.mjs";
import { health, ready } from "../../shared/api";

const head = "a".repeat(40);
const env = { ...target, BUILD: head };
test("allow only explicit staging", () => expect(() => validate(env, head)).not.toThrow());
for (const key of Object.keys(env))
  test("reject missing or mismatched " + key, () => {
    for (const value of [undefined, "production"])
      expect(() => validate({ ...env, [key]: value }, head)).toThrow();
  });
test("reject incorrect wire contracts", () => {
  expect(health.safeParse({ status: "ok" }).success).toBe(false);
  expect(ready.safeParse("<html>").success).toBe(false);
});
