import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const classic = new Map(
  Object.entries(JSON.parse(readFileSync("scripts/classic-assets.json", "utf8"))),
);
const ocr = new Map(Object.entries(JSON.parse(readFileSync("scripts/ocr-assets.json", "utf8"))));
for (const file of readdirSync("dist/client", { recursive: true })) {
  const path = file.replaceAll("\\", "/");
  if (["assets", "assets/ocr", "assets/ocr/core", "assets/ocr/lang"].includes(path)) continue;
  if (path === "classic" || path.startsWith("classic/")) {
    if ([...classic.keys()].some((key) => key.startsWith(path + "/"))) continue;
    if (
      createHash("sha256")
        .update(readFileSync("dist/client/" + file))
        .digest("hex") !== classic.get(path)
    )
      throw Error("Unexpected classic asset " + path);
    classic.delete(path);
    continue;
  }
  if (ocr.has(path)) {
    if (
      createHash("sha256")
        .update(readFileSync("dist/client/" + file))
        .digest("hex") !== ocr.get(path)
    )
      throw Error("OCR digest changed: " + file);
    ocr.delete(path);
    continue;
  }
  if (
    !/^(index\.html|ufree\.svg|_headers|assets[/\\]((index|Circle|Messages|messages|plus|search|chevron-right|Events|events|findTime|EventEditor|FindTime|planner|matching|Landscape|Social|social|Inbox|Calendar|Academics|academic|schedule|calendar|School|catalog|Editor|preload-helper)-[\w-]+\.(js|css)|dm-sans-latin-wght-normal-[\w-]+\.woff2))$/.test(
      file,
    )
  )
    throw Error("Unexpected public asset " + file);
  if (
    /archive[/\\]|fixture_identity|fixture_budget|fixture_case|fixture_item|X-Test-Actor|homeExportButton|homeImportButton|CLOUDFLARE_API_TOKEN|\.dev\.vars|BEGIN PRIVATE KEY/i.test(
      readFileSync("dist/client/" + file, "utf8"),
    )
  )
    throw Error("Forbidden client content");
}
if (classic.size) throw Error("Missing classic assets");
if (ocr.size) throw Error("Missing OCR assets");
if (
  /fixture_identity|fixture_budget|fixture_case|fixture_item|X-Test-Actor|fixture_owner|preview_dm|preview_social|preview_academic|preview_event|preview_viewer|preview_media/i.test(
    readFileSync("dist/worker/index.js", "utf8"),
  )
)
  throw Error("Test code in Worker");
