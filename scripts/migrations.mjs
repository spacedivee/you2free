import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("database/manifest.json", "utf8"));
const actual = {};
for (const dir of ["database/migrations", "database/test-only", "database/preview"]) {
  const files = readdirSync(dir).sort();
  assert.ok(files.length);
  for (const [i, file] of files.entries()) {
    assert.match(file, new RegExp("^" + String(i + 1).padStart(4, "0") + "_[a-z_]+[.]sql$"));
    const path = dir + "/" + file;
    const sql = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
    assert.doesNotMatch(sql, /\b(DROP|TRUNCATE|TOKEN|PASSWORD|UPDATE|DELETE FROM)\b/i);
    if (dir === "database/migrations") assert.doesNotMatch(sql, /fixture_/i);
    actual[path] = createHash("sha256").update(sql).digest("hex");
  }
}
assert.deepEqual(actual, manifest, "Migration history differs from reviewed manifest");
