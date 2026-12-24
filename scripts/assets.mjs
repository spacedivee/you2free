import { readdirSync, readFileSync } from "node:fs";

for (const file of readdirSync("dist/client", { recursive: true })) {
  if (file === "assets") continue;
  if (!/^(index\.html|_headers|assets[/\\]index-[\w-]+\.(js|css))$/.test(file))
    throw Error("Unexpected public asset " + file);
  if (
    /archive[/\\]|homeExportButton|homeImportButton|CLOUDFLARE_API_TOKEN|\.dev\.vars|BEGIN PRIVATE KEY/i.test(
      readFileSync("dist/client/" + file, "utf8"),
    )
  )
    throw Error("Forbidden client content");
}
