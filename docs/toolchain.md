# Reproducible builds

Node 24.21.0, npm 11.19.0. package.json pins direct versions and package-lock.json locks the graph. Review both on upgrades. Install with npm ci. Native builds rely on the esbuild and workerd install scripts. npm may flag their approval status.

The actual dev baseline already used Wrangler. Keep Wrangler 4.177.0 with Vite 8.4.5 producing dist/client before a Worker dry run to dist/worker. No second CLI or beta plugin. Use 2026-12-17, the date supported by pinned workerd 1.20261217.1. Review date changes with runtime tests. No compatibility flags. See [Cloudflare installation](https://developers.cloudflare.com/workers/wrangler/install-and-update/), [React example](https://github.com/cloudflare/templates/tree/main/vite-react-template) and [Hono](https://hono.dev/docs/getting-started/cloudflare-workers).

npm run lint checks Biome, migration order and module boundaries. npm run typecheck regenerates ignored Worker declarations then checks browser, Worker and tooling independently. npm test checks contracts and target rejection. npm run build checks public output. npm run test:worker runs the built module in Miniflare. npm run db:local applies migrations and seeds local D1. npm run test:e2e starts a separate local Worker on 8893 for Chromium. npm run verify runs these steps in sequence. npm run check:target is for approved staging releases only.
