# ADR-001 · Deployment

Use one same-origin React application with Hono on Workers and bound D1. Static Assets handles navigation. Only API paths need Worker-first routing. This avoids cross-origin sessions and VM maintenance. Pages Functions would split the deployment model from the existing Worker. Reconsider separate hosting when measured CPU, database locality or independent scaling warrants it. Workers have bounded CPU and no persistent local filesystem.

# ADR-002 · Ownership

```
frontend/src/app → frontend/src/lib → shared/api
                    ↓ HTTP
backend/src/index → services → repositories → DB
        ↓
     shared/api
```

One package keeps contracts easy to check. The entry owns middleware and both routes until new features warrant separate files. Browser code gets only public schemas. Future feature UI belongs under frontend/src/features, reusable controls under components. Keep calendar logic independent of display. No identity or private data routes until authorization exists. No durable browser records. Media, jobs, realtime and production infrastructure remain unprovisioned. Archive and docs stay outside both bundles.
