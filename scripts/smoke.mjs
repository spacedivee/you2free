import assert from "node:assert/strict";

const origin = "https://you2free-staging.dd-dd-david00.workers.dev";
async function check(path, status, method = "GET") {
  const res = await fetch(origin + path, {
    method,
    signal: AbortSignal.timeout(12000),
    redirect: "error",
  });
  assert.equal(res.status, status, path);
  return res;
}
await check("/api/v1/preview/messages", 404, "POST");
await check("/api/v1/messages", 404, "POST");
const home = await (await check("/", 200)).text();
const asset = home.match(/\/assets\/index-[\w-]+\.js/)?.[0];
assert.ok(asset);
await check(asset, 200);
assert.deepEqual(await (await check("/api/v1/health", 200)).json(), {
  service: "you2free",
  status: "ok",
  build: process.env.BUILD,
});
assert.equal((await (await check("/api/v1/ready", 200)).json()).status, "ready");
assert.equal((await (await check("/api/v1/unknown", 404)).json()).code, "not_found");
assert.equal((await check("/api/v1/ready", 405, "POST")).headers.get("allow"), "GET");
await check("/assets/missing.js", 404);
for (const path of [
  "/api/v1/fixtures",
  "/api/v1/preview/me/onboarding",
  "/api/v1/preview/me/calendar",
  "/api/v1/preview/me/academic",
  "/api/v1/preview/me/social",
  "/api/v1/preview/availability/compare",
  "/api/v1/availability/compare",
  "/api/v1/me/notifications",
  "/api/v1/me/friends",
  "/api/v1/me/groups",
  "/api/v1/me/classmates",
  "/api/v1/me/academic/semesters",
  "/api/v1/me/profile",
  "/api/v1/me",
  "/api/v1/auth/session",
  "/api/v1/admin/reports",
  "/api/v1/calendar/events",
]) {
  const response = await check(path, 404);
  assert.match(response.headers.get("content-type") ?? "", /^application\/problem\+json/);
  assert.equal((await response.json()).code, "not_found");
}
console.log("Staging smoke passed", process.env.BUILD);
