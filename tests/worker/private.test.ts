import { readdirSync, readFileSync } from "node:fs";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { convertV4MiniflareOptions, Miniflare, Response as WorkerResponse } from "miniflare";
import { expect, test } from "vitest";

test("separate Access sessions sync and reject stale edits without a guest cookie", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const HOST = "account.example.com",
    ISSUER = "https://example.cloudflareaccess.com",
    AUD = "account",
    OWNER_EMAIL = "owner@example.com";
  const sign = (sub: string, email = OWNER_EMAIL, aud = AUD) =>
    new SignJWT({ email })
      .setSubject(sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .setAudience(aud)
      .setIssuer(ISSUER)
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .sign(privateKey);
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "dist/test-only/private.js",
      compatibilityDate: "2026-12-17",
      d1Databases: ["DB"],
      bindings: { HOST, ISSUER, AUD, OWNER_EMAIL, TARGET: "private" },
      outboundService: async (req) => {
        expect(req.url).toBe(ISSUER + "/cdn-cgi/access/certs");
        return WorkerResponse.json({ keys: [{ ...jwk, kid: "test", alg: "RS256" }] });
      },
    }),
  );
  try {
    const db = await mf.getD1Database("DB");
    for (const name of readdirSync("database/preview").sort()) {
      const sql = readFileSync("database/preview/" + name, "utf8");
      await db.batch(
        sql
          .split(";")
          .filter((x) => x.trim())
          .map((x) => db.prepare(x)),
      );
    }
    const call = (jwt: string, path = "start", method = "POST", name?: string) =>
      mf.dispatchFetch("https://" + HOST + "/api/v1/preview/" + path, {
        method,
        headers: {
          origin: "https://" + HOST,
          "X-YouFree-Preview": "local",
          "Cf-Access-Jwt-Assertion": jwt,
          "Content-Type": "application/json",
        },
        body: name ? JSON.stringify({ step: "profile", version: 1, name, bio: "" }) : undefined,
      });
    const a = await sign("a"),
      b = await sign("b");
    for (const invalid of [
      "",
      await sign("other", "other@example.com"),
      await sign("a", OWNER_EMAIL, "elsewhere"),
    ])
      expect((await call(invalid)).status).toBe(401);
    expect((await call(a)).status).toBe(200);
    expect((await call(b)).headers.has("set-cookie")).toBe(false);
    const before = await (await call(b, "sync", "GET")).text();
    expect((await call(a, "me/profile", "PATCH", "Robin")).status).toBe(200);
    expect(await (await call(b, "sync", "GET")).text()).not.toBe(before);
    expect((await call(b, "me/profile", "PATCH", "Old")).status).toBe(412);
    expect((await call(a, "exit")).status).toBe(403);
    expect(await (await call(b)).json()).toMatchObject({ name: "Robin", profileVersion: 2 });
  } finally {
    await mf.dispose();
  }
}, 20000);
