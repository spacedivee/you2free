import { Hono } from "hono";
import { base, health, ready } from "../../shared/api";
import { failure } from "./middleware/problem";
import { readiness } from "./services/readiness";

const app = new Hono<{ Bindings: Env; Variables: { id: string; outcome: string; rows: number } }>();
const live = base + "/health";
const check = base + "/ready";
app.onError((_, c) => failure("internal_error", c.get("id")));
app.use("*", async (c, next) => {
  const path = c.req.path;
  if (path !== "/api" && !path.startsWith("/api/")) {
    if (
      c.req.method === "GET" &&
      c.req.header("Sec-Fetch-Mode") === "navigate" &&
      !path.startsWith("/assets/") &&
      !path.split("/").pop()?.includes(".")
    ) {
      return c.env.ASSETS.fetch(new URL("/", c.req.url));
    }
    return new Response(null, { status: 404 });
  }
  const start = Date.now();
  const id = crypto.randomUUID();
  c.set("id", id);
  c.header("X-Request-Id", id);
  c.header("Cache-Control", "no-store");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  c.header("X-Robots-Tag", "noindex");
  await next();
  if (c.res.status >= 400 || Math.random() < 0.1)
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        requestId: id,
        environment: c.env.TARGET,
        build: c.env.BUILD,
        route: [live, check].includes(c.req.path) ? c.req.path : "unknown",
        method: c.req.method,
        status: c.res.status,
        elapsedMs: Date.now() - start,
        outcome: c.get("outcome"),
        rowsRead: c.get("rows"),
      }),
    );
});
app.all("*", async (c) => {
  const path = c.req.path;
  const requestId = c.get("id");
  if (path !== live && path !== check) return failure("not_found", requestId);
  if (c.req.method !== "GET") {
    c.header("Allow", "GET");
    return failure("method_not_allowed", requestId, { Allow: "GET" });
  }
  if (path === live)
    return c.json(health.parse({ service: "you2free", status: "ok", build: c.env.BUILD }));
  if (!(await c.env.READY_LIMIT.limit({ key: "readiness" })).success) {
    c.header("Retry-After", "60");
    return failure("rate_limited", requestId, { "Retry-After": "60" });
  }
  const state = await readiness(c.env);
  c.set("outcome", state.reason);
  c.set("rows", state.rows);
  return state.ok
    ? c.json(ready.parse({ status: "ready" }))
    : c.json({ status: "unavailable", requestId }, 503);
});
export default app;
