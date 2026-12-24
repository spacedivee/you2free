# API v1

GET /api/v1/health returns status ok, service you2free and build (local or exact revision), without D1. GET /api/v1/ready requires the schema and target markers. It returns status ready or a generic 503 unavailable and requestId. A shared per-location limiter allows 60 checks per minute before 429. It bounds database probes and can also throttle legitimate traffic. See [rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

Unknown API paths give 404 not_found. Unsupported writes give 405 method_not_allowed and Allow GET. Internal errors map to 500 internal_error. Responses carry X-Request-Id and no-store. No credentialed cross-origin access. Clients validate JSON, cancel stale checks and time out after five seconds. Retrying is manual.

[SPA navigation](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) uses HTML revalidation and immutable hashed assets. Keep older clients compatible during releases.
