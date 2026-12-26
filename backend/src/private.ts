import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import { workspace } from "./preview";

type PrivateEnv = Env & {
  HOST: string;
  PUBLIC_HOST?: string;
  ISSUER: string;
  AUD: string;
  OWNER_EMAIL: string;
};
let cached: { issuer: string; keys: JWTVerifyGetKey } | undefined;

export async function identify(
  token: string,
  env: Pick<PrivateEnv, "ISSUER" | "AUD" | "OWNER_EMAIL">,
  keys: JWTVerifyGetKey,
) {
  const { payload } = await jwtVerify(token, keys, {
    issuer: env.ISSUER,
    audience: env.AUD,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "iat", "sub", "email"],
  });
  if (
    typeof payload.email !== "string" ||
    !payload.sub ||
    payload.email.toLowerCase() !== env.OWNER_EMAIL.toLowerCase()
  )
    throw Error("Denied");
  // Use the verified email across OTP sessions. Never store an email or token in the workspace.
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(env.ISSUER + "\n" + payload.email.toLowerCase()),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(req: Request, env: PrivateEnv, ctx: ExecutionContext) {
    const url = new URL(req.url);
    const token = req.headers.get("Cf-Access-Jwt-Assertion");
    const denied = () =>
      new Response("Sign in with Cloudflare Access.", {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    if (
      !token ||
      env.TARGET !== "private" ||
      url.protocol !== "https:" ||
      url.hostname !== env.HOST ||
      !env.AUD ||
      !env.OWNER_EMAIL ||
      !/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ISSUER)
    )
      return denied();
    if (cached?.issuer !== env.ISSUER)
      cached = {
        issuer: env.ISSUER,
        keys: createRemoteJWKSet(new URL("/cdn-cgi/access/certs", env.ISSUER)),
      };
    const owner = await identify(token, env, cached.keys).catch(() => null);
    if (!owner) return denied();
    if (env.PUBLIC_HOST) {
      const target = "https://" + env.PUBLIC_HOST;
      const state = url.searchParams.get("state");
      if (url.pathname === "/connect" && state && /^[a-f0-9-]{36}$/.test(state)) {
        const ticket = crypto.randomUUID();
        await env.DB.prepare("INSERT INTO yf_nonce VALUES(?,?,?,?)")
          .bind("link:" + ticket, state, owner, Date.now() + 60000)
          .run();
        return new Response(null, {
          status: 302,
          headers: {
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            Location: target + "/return?ticket=" + ticket,
          },
        });
      }
      if (url.pathname.startsWith("/api/")) return denied();
      return Response.redirect(target + "/existing", 302);
    }
    if (url.pathname.startsWith("/api/")) return workspace(owner).fetch(req, env, ctx);
    const asset =
      req.headers.get("Sec-Fetch-Mode") === "navigate" && !url.pathname.includes(".")
        ? new URL("/", url)
        : url;
    const result = await env.ASSETS.fetch(asset);
    const response = new Response(result.body, result);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  },
};
