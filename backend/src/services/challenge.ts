import { z } from "zod";

const verdict = z.object({
  success: z.literal(true),
  hostname: z.string(),
  action: z.string(),
  challenge_ts: z.iso.datetime({ offset: true }),
});
type Config = { secret: string; hostname: string; action: "register" | "login" | "recover" };
export async function verifyChallenge(
  config: Config,
  token: unknown,
  send: typeof fetch = fetch,
  now = Date.now(),
): Promise<"verified" | "denied" | "unavailable"> {
  if (!config.secret || !config.hostname) return "unavailable";
  if (typeof token !== "string" || !token.trim() || token.length > 2048) return "denied";
  try {
    const res = await send("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
      body: new URLSearchParams({ secret: config.secret, response: token }),
    });
    if (!res.ok) return "unavailable";
    const value = verdict.safeParse(await res.json());
    if (!value.success) return "denied";
    const age = now - Date.parse(value.data.challenge_ts);
    return value.data.hostname === config.hostname &&
      value.data.action === config.action &&
      age >= 0 &&
      age < 300000
      ? "verified"
      : "denied";
  } catch {
    return "unavailable";
  }
}
