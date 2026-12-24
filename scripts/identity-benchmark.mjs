import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { argon2id } from "@noble/hashes/argon2.js";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { build } from "vite";

await build({
  configFile: false,
  build: {
    outDir: "dist/test-only",
    emptyOutDir: false,
    lib: { entry: "tests/identity/benchmark.ts", formats: ["es"], fileName: () => "benchmark.js" },
  },
});
const mf = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    scriptPath: "dist/test-only/benchmark.js",
    compatibilityDate: "2026-12-17",
  }),
);
const summary = (values) => {
  const sorted = values.toSorted((a, b) => a - b);
  return {
    n: sorted.length,
    p50: sorted[Math.ceil(sorted.length * 0.5) - 1],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
};
async function probe(name) {
  const start = performance.now();
  const res = await mf.dispatchFetch("http://localhost/" + name);
  assert.equal(res.status, 200);
  const result = await res.json();
  if (result.unsupported) return result;
  assert.equal(result.bytes, 32);
  return performance.now() - start;
}
try {
  const report = {};
  for (const name of ["native", "argon"]) {
    const warm = await probe(name);
    if (typeof warm !== "number") {
      report[name] = warm;
      continue;
    }
    const single = [],
      paired = [];
    for (let i = 0; i < 10; i++) single.push(await probe(name));
    for (let i = 0; i < 5; i++) paired.push(...(await Promise.all([probe(name), probe(name)])));
    report[name] = { singleWallMs: summary(single), pairedWallMs: summary(paired) };
  }
  // A separate CPU proxy, never attributed to Cloudflare or subtracted from Worker timings.
  const cpu = [];
  for (let i = 0; i < 10; i++) {
    const sample = crypto.getRandomValues(new Uint8Array(32));
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const start = process.cpuUsage();
    argon2id(sample, salt, { m: 19456, t: 2, p: 1, dkLen: 32 });
    const usage = process.cpuUsage(start);
    cpu.push((usage.user + usage.system) / 1000);
  }
  report.nodeArgonCpuMs = summary(cpu);
  report.nodeProcessPeakRssKiB = process.resourceUsage().maxRSS;
  writeFileSync("dist/test-only/identity-benchmark.json", JSON.stringify(report, null, 2));
  console.log(report);
} finally {
  await mf.dispose();
}
