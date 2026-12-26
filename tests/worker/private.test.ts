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
    const host = "you2free-app.example.workers.dev";
    const publicApp = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        scriptPath: "dist/test-only/accounts.js",
        compatibilityDate: "2026-12-17",
        d1Databases: ["DB"],
        bindings: { HOST: host, LEGACY: HOST, TARGET: "accounts" },
        ratelimits: { AUTH_LIMIT: { namespace_id: "17", simple: { limit: 30, period: 60 } } },
      }),
    );
    try {
      await mf.setOptions(
        convertV4MiniflareOptions({
          modules: true,
          scriptPath: "dist/test-only/private.js",
          compatibilityDate: "2026-12-17",
          d1Databases: ["DB"],
          bindings: { HOST, ISSUER, AUD, OWNER_EMAIL, TARGET: "private", PUBLIC_HOST: host },
          outboundService: async () =>
            WorkerResponse.json({ keys: [{ ...jwk, kid: "test", alg: "RS256" }] }),
        }),
      );
      const start = await publicApp.dispatchFetch("https://" + host + "/existing", {
        redirect: "manual",
      });
      const bridge = await mf.dispatchFetch(start.headers.get("location")!, {
        redirect: "manual",
        headers: { "Cf-Access-Jwt-Assertion": a },
      });
      expect(bridge.status).toBe(302);
      const target = bridge.headers.get("location")!;
      const db2 = await publicApp.getD1Database("DB");
      for (const file of readdirSync("database/preview").sort()) {
        await db2.batch(
          readFileSync("database/preview/" + file, "utf8")
            .split(";")
            .filter((x) => x.trim())
            .map((x) => db2.prepare(x)),
        );
      }
      for (const table of ["yf_nonce", "preview_viewer"]) {
        const { results } = await (await mf.getD1Database("DB"))
          .prepare("SELECT * FROM " + table)
          .all();
        for (const row of results)
          await db2
            .prepare(
              "INSERT OR REPLACE INTO " +
                table +
                " VALUES(" +
                Object.keys(row)
                  .map(() => "?")
                  .join(",") +
                ")",
            )
            .bind(...Object.values(row))
            .run();
      }
      const finish = () =>
        publicApp.dispatchFetch(target, {
          redirect: "manual",
          headers: { cookie: start.headers.get("set-cookie")!.split(";")[0] },
        });
      const ret = await finish();
      expect(ret.status).toBe(302);
      expect((await finish()).status).toBe(401);
      const cookie = ret.headers
        .getSetCookie()
        .find((x) => x.startsWith("__Host-yf="))!
        .split(";")[0];
      const person = await publicApp
        .dispatchFetch("https://" + host + "/api/auth/me", { headers: { cookie } })
        .then((r) => r.json() as Promise<{ person: string }>);
      const view = await publicApp.dispatchFetch("https://" + host + "/api/v1/preview/start", {
        method: "POST",
        headers: {
          cookie,
          origin: "https://" + host,
          "X-YouFree-Account": person.person,
          "X-YouFree-Preview": "local",
        },
      });
      expect(await view.json()).toMatchObject({ name: "Robin" });
    } finally {
      await publicApp.dispose();
    }
  } finally {
    await mf.dispose();
  }
}, 45000);
