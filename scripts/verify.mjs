import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { evaluate } from "./gates.mjs";
import { drill } from "./recovery-drill.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const hash = (data) => createHash("sha256").update(data).digest("hex");
const digest = (file) => hash(readFileSync(file));
const revision = git("rev-parse", "HEAD");
const dirty = () => !!git("status", "--porcelain");
const clean = !dirty();
const gates = json("docs/phase-11/gates.json");
const report = {
  revision,
  clean,
  started: new Date().toISOString(),
  runner: process.platform + "-" + process.arch,
  node: process.version,
  environment: "local Wrangler and synthetic fixtures",
  migrationDigest: digest("database/manifest.json"),
  steps: [],
  tests: {},
  verified: false,
};
mkdirSync(".wrangler", { recursive: true });
const root = mkdtempSync(".wrangler/run-");
const file = join(root, "evidence.json");
function step(name, args = [], env = {}) {
  const started = performance.now();
  const child = spawnSync(process.execPath, [process.env.npm_execpath, "run", name, ...args], {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  report.steps.push({ name, ms: Math.round(performance.now() - started), exit: child.status });
  if (child.status !== 0) throw Error("Verification failed at " + name);
}
function suite(name) {
  const path = join(root, name.replaceAll(":", "-") + ".json").replaceAll("\\", "/");
  step(name, ["--", "--reporter=default", "--reporter=json", "--outputFile.json=" + path]);
  const data = json(path);
  const tests = data.testResults.flatMap((s) => s.assertionResults);
  assert.ok(
    data.success &&
      tests.length > 0 &&
      tests.length === data.numTotalTests &&
      tests.every((t) => t.status === "passed"),
    "Incomplete " + name,
  );
  report.tests[name] = tests.length;
}
function browser() {
  const path = join(root, "browser.json");
  step("test:e2e", ["--", "--forbid-only", "--reporter=dot,json"], {
    PLAYWRIGHT_JSON_OUTPUT_FILE: path,
  });
  const data = json(path);
  const { expected, skipped, unexpected, flaky } = data.stats;
  assert.ok(
    expected > 0 && !skipped && !unexpected && !flaky && !data.errors.length,
    "Incomplete browser suite",
  );
  const collect = (s) => [...(s.specs ?? []), ...(s.suites ?? []).flatMap(collect)];
  const specs = collect(data);
  assert.ok(
    specs.length === expected &&
      specs.every(
        (s) =>
          s.tests.length === 1 &&
          s.tests[0].results.length === 1 &&
          s.tests[0].results[0].status === "passed",
      ),
  );
  report.tests.browser = expected;
  const metrics = specs
    .find((s) => s.title.startsWith("75/perf/001 "))
    ?.tests[0].results[0].stdout.find((x) => x.text?.startsWith("LOCAL_MS "));
  assert.ok(metrics, "Missing workload measurements");
  const samples = JSON.parse(metrics.text.slice("LOCAL_MS ".length));
  report.localRoundTripMs = {};
  for (const key of ["event", "calendar", "compare", "message"]) {
    const { samples: n, p50, p95, p99 } = samples[key];
    assert.ok(
      n === 10 &&
        [p50, p95, p99].every(Number.isSafeInteger) &&
        p50 >= 0 &&
        p50 <= p95 &&
        p95 <= p99,
    );
    report.localRoundTripMs[key] = { n, p50, p95, p99 };
  }
  report.journeys = Array.from({ length: 7 }, (_, i) => "75/J0" + (i + 1) + "/001").map((id) => {
    assert.ok(
      specs.some((s) => s.title.startsWith(id + " ")),
      "Missing " + id,
    );
    return { id, scope: "guest preview", status: "PASS" };
  });
}
try {
  step("lint");
  step("typecheck");
  suite("test");
  report.drill = await drill();
  step("build");
  const assets = readdirSync("dist/client", { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).replaceAll("\\", "/"))
    .sort();
  assert.ok(assets.includes("dist/client/index.html"));
  report.buildDigest = hash(
    JSON.stringify([...assets, "dist/worker/index.js"].map((path) => [path, digest(path)])),
  );
  suite("test:worker");
  step("db:local");
  browser();
  assert.equal(git("rev-parse", "HEAD"), revision);
  report.clean = clean && !dirty();
  if (process.env.GITHUB_ACTIONS)
    assert.ok(report.clean && revision === process.env.GITHUB_SHA, "Runner revision mismatch");
  report.verified = true;
} finally {
  const result = evaluate(gates, revision, report.clean && report.verified);
  const summary = { ...report, finished: new Date().toISOString(), ...result };
  const content = JSON.stringify(summary, null, 2);
  writeFileSync(file, content + "\n");
  console.log("Evidence", file, "Preview verified", report.verified, "Production", result.decision);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      "## Phase 11 · " + result.decision + "\n\n    " + content.replaceAll("\n", "\n    ") + "\n",
    );
}
