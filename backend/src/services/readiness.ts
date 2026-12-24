import { markers } from "../repositories/metadata";
export async function readiness(env: Env) {
  if (
    !(
      (env.TARGET === "local" && env.BUILD === "local") ||
      (env.TARGET === "staging" && /^[a-f0-9]{40}$/.test(env.BUILD))
    )
  )
    return { ok: false, reason: "configuration", rows: 0 };
  try {
    const data = await markers(env.DB);
    const ok = data.environment === env.TARGET && data.schema === "1";
    return { ok, reason: ok ? "ready" : "marker", rows: data.rows };
  } catch {
    return { ok: false, reason: "storage", rows: 0 };
  }
}
