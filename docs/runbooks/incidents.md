# Incident response

In Workers & Pages select you2free-staging. Compare Metrics, Logs and Deployments by build and request ID. Inspect D1 database metrics for row counts and query latency. Logs sample successful requests at 10% and include failures. Do not log query parameters, request bodies, cookies or raw URLs. Limit dashboard access and confirm retention.

Investigate repeated 503s, 5xx above 1% for 15 minutes with meaningful volume, unexpected CPU or row spikes, or simple-read p95 over 500 ms. Stop deployments, identify the first failing build, check bindings, then use the recovery runbook. For suspected credential exposure revoke first, review audit history and access, rotate affected credentials and document impact privately. Verify recovery with smoke checks.
