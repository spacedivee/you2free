import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:8893";
export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  use: { baseURL },
  webServer: {
    command:
      "node node_modules/wrangler/bin/wrangler.js dev backend/src/preview.ts --local --ip 127.0.0.1 --port 8893 --inspector-port 9393 --show-interactive-dev-session=false",
    url: baseURL + "/api/v1/health",
    timeout: 120000,
  },
});
