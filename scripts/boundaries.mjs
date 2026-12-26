import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";

const seen = new Set();
function visit(file, stack = []) {
  if (stack.includes(file)) throw Error("Import cycle: " + file);
  if (seen.has(file)) return;
  seen.add(file);
  const root = file.split(sep)[0];
  const code = readFileSync(file, "utf8");
  for (const [, source] of code.matchAll(
    /(?:\bfrom\s+|import\s*\(?\s*|require\s*\(\s*)["']([^"']+)["']/g,
  )) {
    if (/(^|[/\\])archive\b/i.test(source)) throw Error("Archive reference");
    if (!source.startsWith(".")) {
      if (
        ![
          "@tanstack/react-query",
          "lucide-react",
          "tailwindcss",
          "react",
          "react-dom/client",
          "hono",
          "jose",
          "@simplewebauthn/browser",
          "@simplewebauthn/server",
          "hono/cookie",
          "zod",
          "@js-temporal/polyfill",
        ].includes(source)
      )
        throw Error("Unexpected dependency " + source);
      if (root === "shared" && source !== "zod" && source !== "@js-temporal/polyfill")
        throw Error("Shared runtime dependency");
      continue;
    }
    const target = normalize(join(dirname(file), source));
    if (![root, "shared"].includes(target.split(sep)[0]))
      throw Error("Invalid dependency: " + file + " -> " + source);
    const resolved = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
      .map((ext) => normalize(target + ext))
      .find((p) => existsSync(p) && /\.(tsx?|css)$/.test(p));
    if (!resolved) throw Error("Unresolved " + target);
    visit(resolved, [...stack, file]);
  }
}
for (const root of ["frontend/src", "backend/src", "shared"])
  for (const file of readdirSync(root, { recursive: true }))
    if (/\.tsx?$/.test(file)) visit(join(root, file));
const migrations = readdirSync("database/migrations").sort();
if (
  !migrations.length ||
  migrations.some(
    (name, i) => !name.startsWith(String(i + 1).padStart(4, "0") + "_") || !name.endsWith(".sql"),
  )
)
  throw Error("Migration order");
