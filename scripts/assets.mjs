import { readdirSync, readFileSync } from "node:fs";

for (const file of readdirSync("dist/client", { recursive: true })) {
  if (file === "assets") continue;
  if (
    !/^(index\.html|_headers|assets[/\\]((index|Circle|Messages|messages|plus|search|chevron-right|Events|events|findTime|EventEditor|FindTime|planner|matching|Landscape|Social|social|Inbox|Calendar|Academics|academic|schedule|calendar|School|catalog|Editor|preload-helper)-[\w-]+\.(js|css)|dm-sans-latin-wght-normal-[\w-]+\.woff2))$/.test(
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
if (
  /fixture_identity|fixture_budget|fixture_case|fixture_item|X-Test-Actor|fixture_owner|preview_dm|preview_social|preview_academic|preview_event|preview_viewer|preview_media/i.test(
    readFileSync("dist/worker/index.js", "utf8"),
  )
)
  throw Error("Test code in Worker");
