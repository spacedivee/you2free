import {
  type AuthenticationResponseJSON,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { failure, Rejection, readJson } from "./middleware/problem";
import { workspace } from "./preview";

type Runtime = Env & {
  HOST: string;
  LEGACY: string;
  ORIGINAL_HANDLE?: string;
  AUTH_LIMIT: RateLimit;
};
const app = new Hono<{ Bindings: Runtime }>();
const session = "__Host-yf",
  nonce = "__Host-ceremony",
  link = "__Host-link";
const flags = { path: "/", secure: true, httpOnly: true, sameSite: "Lax" as const };
const ttl = 30 * 86400;
const handle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,23}$/)
  .refine((x) => !["youfree", "admin", "support", "you2free", "original"].includes(x));
async function digest(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
app.onError((e) =>
  failure(
    e instanceof Rejection ? e.code : e instanceof z.ZodError ? "invalid" : "unavailable",
    crypto.randomUUID(),
  ),
);
app.use("*", async (c, next) => {
  const url = new URL(c.req.url);
  if (c.env.TARGET !== "accounts" || url.host !== c.env.HOST || url.protocol !== "https:")
    throw new Rejection("forbidden");
  if (url.pathname === "/classic") return c.redirect("/classic/" + url.search, 302);
  if (url.pathname.startsWith("/classic/")) return c.env.ASSETS.fetch(c.req.raw);
  if (!url.pathname.startsWith("/api/") && !["/existing", "/return"].includes(url.pathname)) {
    const asset =
      c.req.header("Sec-Fetch-Mode") === "navigate" && !url.pathname.includes(".")
        ? new URL("/", url)
        : url;
    return c.env.ASSETS.fetch(asset);
  }
  c.header("Cache-Control", "private, no-store");
  c.header("Referrer-Policy", "no-referrer");
  if (c.req.method !== "GET" && c.req.header("Origin") !== url.origin)
    throw new Rejection("forbidden");
  if (
    (url.pathname.startsWith("/api/auth/") || !url.pathname.startsWith("/api/")) &&
    !(await c.env.AUTH_LIMIT.limit({ key: c.req.header("CF-Connecting-IP") ?? "local" })).success
  )
    throw new Rejection("rate_limited");
  await next();
});
async function issue(db: D1Database, owner: string, previous?: string) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  await db.batch([
    db
      .prepare("DELETE FROM yf_session WHERE digest=? OR expires<=?")
      .bind(await digest(previous ?? ""), Date.now()),
    db
      .prepare("INSERT INTO yf_session VALUES(?,?,?)")
      .bind(await digest(token), owner, Date.now() + ttl * 1000),
  ]);
  return token;
}
app.get("/existing", async (c) => {
  const state = crypto.randomUUID();
  setCookie(c, link, state, { ...flags, maxAge: 600 });
  return c.redirect("https://" + c.env.LEGACY + "/connect?state=" + state);
});
app.get("/return", async (c) => {
  const state = getCookie(c, link),
    ticket = c.req.query("ticket");
  if (!state || !ticket) throw new Rejection("unauthenticated");
  const row = await c.env.DB.prepare(
    "DELETE FROM yf_nonce WHERE id=? AND challenge=? AND expires>? AND handle IS NOT NULL RETURNING handle",
  )
    .bind("link:" + ticket, state, Date.now())
    .first<{ handle: string }>();
  if (!row) throw new Rejection("unauthenticated");
  const owner = row.handle;
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT OR IGNORE INTO yf_account(owner,handle,person) VALUES(?,?,?)").bind(
      owner,
      c.env.ORIGINAL_HANDLE ?? "original",
      crypto.randomUUID(),
    ),
    c.env.DB.prepare(
      "UPDATE preview_viewer SET visible=0,sharing=0,discovery=0,version=version+1 WHERE changes()=1 AND id=? AND visible IS NOT NULL",
    ).bind(owner),
  ]);
  deleteCookie(c, link, flags);
  setCookie(c, session, await issue(c.env.DB, owner, getCookie(c, session)), {
    ...flags,
    maxAge: ttl,
  });
  return c.redirect("/");
});
app.post("/api/auth/options", async (c) => {
  const { username } = z
    .strictObject({ username: handle.optional() })
    .parse(await readJson(c.req.raw));
  const db = c.env.DB;
  if (
    username &&
    (username === c.env.ORIGINAL_HANDLE ||
      (await db.prepare("SELECT 1 FROM yf_account WHERE handle=?").bind(username).first()))
  )
    throw new Rejection("conflict");
  const rpID = c.env.HOST;
  const options = username
    ? await generateRegistrationOptions({
        rpID,
        rpName: "YouFree",
        userName: username,
        attestationType: "none",
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      })
    : await generateAuthenticationOptions({ rpID, userVerification: "required" });
  const id = crypto.randomUUID();
  await db.batch([
    db.prepare("DELETE FROM yf_nonce WHERE expires<=?").bind(Date.now()),
    db
      .prepare("INSERT INTO yf_nonce VALUES(?,?,?,?)")
      .bind(id, options.challenge, username ?? null, Date.now() + 300000),
  ]);
  setCookie(c, nonce, id, { ...flags, maxAge: 300 });
  return c.json(options);
});
app.post("/api/auth/finish", async (c) => {
  const db = c.env.DB;
  const id = z.uuid().parse(getCookie(c, nonce));
  const proof = z
    .object({ id: z.string().min(1).max(2048) })
    .passthrough()
    .parse(await readJson(c.req.raw, 65536));
  const data = await db
    .prepare("DELETE FROM yf_nonce WHERE id=? AND expires>? RETURNING challenge,handle")
    .bind(id, Date.now())
    .first<{ challenge: string; handle: string | null }>();
  if (!data) throw new Rejection("unauthenticated");
  const expected = {
    expectedChallenge: data.challenge,
    expectedOrigin: "https://" + c.env.HOST,
    expectedRPID: c.env.HOST,
    requireUserVerification: true,
  };
  let owner: string;
  if (data.handle) {
    const verified = await verifyRegistrationResponse({
      ...expected,
      response: proof as unknown as RegistrationResponseJSON,
    }).catch(() => null);
    if (!verified?.verified) throw new Rejection("unauthenticated");
    const key = verified.registrationInfo.credential;
    owner = crypto.randomUUID();
    const result = await db
      .prepare(
        "INSERT OR IGNORE INTO yf_account(owner,handle,person,credential,public_key,counter) VALUES(?,?,?,?,?,?)",
      )
      .bind(
        owner,
        data.handle,
        crypto.randomUUID(),
        key.id,
        btoa(String.fromCharCode(...key.publicKey)),
        key.counter,
      )
      .run();
    if (!result.meta.changes) throw new Rejection("conflict");
  } else {
    const key = await db
      .prepare("SELECT owner,public_key,counter FROM yf_account WHERE credential=?")
      .bind(proof.id)
      .first<{ owner: string; public_key: string; counter: number }>();
    if (!key) throw new Rejection("unauthenticated");
    const result = await verifyAuthenticationResponse({
      ...expected,
      response: proof as unknown as AuthenticationResponseJSON,
      credential: {
        id: proof.id,
        counter: key.counter,
        publicKey: Uint8Array.from(atob(key.public_key), (x) => x.charCodeAt(0)),
      },
    }).catch(() => null);
    if (!result?.verified) throw new Rejection("unauthenticated");
    owner = key.owner;
    const updated = await db
      .prepare("UPDATE yf_account SET counter=? WHERE owner=? AND counter=?")
      .bind(result.authenticationInfo.newCounter, owner, key.counter)
      .run();
    if (!updated.meta.changes) throw new Rejection("unauthenticated");
  }
  deleteCookie(c, nonce, flags);
  setCookie(c, session, await issue(db, owner, getCookie(c, session)), { ...flags, maxAge: ttl });
  return c.json({ ok: true });
});
app.post("/api/auth/logout", async (c) => {
  const row = await c.env.DB.prepare("DELETE FROM yf_session WHERE digest=? RETURNING owner")
    .bind(await digest(getCookie(c, session) ?? ""))
    .first<{ owner: string }>();
  deleteCookie(c, session, flags);
  return c.json({ ok: true, legacy: row?.owner.length === 64 });
});
app.all("/api/*", async (c) => {
  const token = getCookie(c, session);
  if (!token) throw new Rejection("unauthenticated");
  const account = await c.env.DB.prepare(
    "SELECT a.owner,a.person FROM yf_session s JOIN yf_account a ON a.owner=s.owner WHERE s.digest=? AND s.expires>?",
  )
    .bind(await digest(token), Date.now())
    .first<{ owner: string; person: string }>();
  if (!account) throw new Rejection("unauthenticated");
  if (c.req.path === "/api/auth/me") return c.json({ person: account.person });
  if (c.req.header("X-YouFree-Account") !== account.person) throw new Rejection("unauthenticated");
  return workspace(account.owner, account.person).fetch(c.req.raw, c.env, c.executionCtx);
});
export default app;
