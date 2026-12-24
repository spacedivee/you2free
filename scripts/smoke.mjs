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
console.log("Staging smoke passed", process.env.BUILD);
