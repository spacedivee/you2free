// Staging bundles index.ts alone. Only the private entry supplies an authenticated owner.

import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { emptySections, sections } from "../../shared/sections";
import { edit, nextStep } from "../../shared/setup";
import worker from "./index";
import { failure, Rejection, readJson } from "./middleware/problem";
import { timetable } from "./repositories/academic";
import { calendar } from "./repositories/calendar";
import { compare } from "./repositories/compare";
import { messages } from "./repositories/messages";
import { compareAccounts, connections, network, sharedDay } from "./repositories/network";
import { persist, readViewer } from "./repositories/preview";
import { social } from "./repositories/social";
import { changeImage, cleanMedia, serveImage } from "./services/avatar";

export function workspace(account?: string, person?: string) {
  const app = new Hono<{ Bindings: Env }>();
  const prefix = "/api/v1/preview";
  const cookie = "yf_preview";
  app.onError((err) =>
    failure(
      err instanceof Rejection ? err.code : err instanceof z.ZodError ? "invalid" : "unavailable",
      crypto.randomUUID(),
    ),
  );
  app.all("*", async (c) => {
    const req = c.req.raw;
    const url = new URL(req.url);
    if (
      !url.pathname.startsWith(prefix + "/") ||
      (!account && (c.env.TARGET !== "local" || url.hostname !== "127.0.0.1"))
    )
      return worker.fetch(req, c.env, c.executionCtx);
    const route = url.pathname.slice(prefix.length);
    const method = req.method;
    if (
      method !== "GET" &&
      (req.headers.get("origin") !== url.origin || req.headers.get("X-YouFree-Preview") !== "local")
    )
      throw new Rejection("forbidden");
    c.header("Cache-Control", "no-store");
    c.header("X-Request-Id", crypto.randomUUID());
    let owner = account ?? getCookie(c, cookie);
    if (account) {
      if (route === "/start" && method === "POST") {
        if (person)
          await c.env.DB.prepare(
            "INSERT OR IGNORE INTO preview_viewer(id,expires,updated) VALUES('network',9007199254740991,0)",
          ).run();
        await c.env.DB.prepare(
          "INSERT OR IGNORE INTO preview_viewer(id,expires,updated) VALUES (?,?,?)",
        )
          .bind(account, Number.MAX_SAFE_INTEGER, Date.now())
          .run();
        return c.json(await readViewer(c.env.DB, account));
      }
      if (route === "/sync" && method === "GET") {
        const stamp =
          await c.env.DB.prepare(`SELECT v.version, v.profile_version, (SELECT version FROM preview_sections WHERE owner=v.id) AS modules, r.revision, s.version AS social,
      (SELECT max(seq) FROM preview_dm WHERE owner=v.id) AS latest,
      (SELECT max(seen) FROM preview_dm WHERE owner=v.id) AS seen
      FROM preview_viewer v LEFT JOIN preview_revision r ON r.owner=v.id
      LEFT JOIN preview_social s ON s.owner=v.id WHERE v.id=?`)
            .bind(account)
            .first();
        if (!stamp) throw new Rejection("unauthenticated");
        if (person) {
          const updates = await c.env.DB.prepare(
            "SELECT (SELECT version FROM preview_social WHERE owner='network') social,max(seq) latest,max(seen) seen FROM preview_dm WHERE owner='network' AND (sender=? OR recipient=?)",
          )
            .bind(person, person)
            .first();
          return c.json({ stamp: JSON.stringify([stamp, updates]) });
        }
        return c.json({ stamp: JSON.stringify(stamp) });
      }
      if (route === "/exit" || route === "/me/profile/image" || route.startsWith("/avatars/"))
        throw new Rejection("forbidden");
    }
    if (route === "/start" && method === "POST") {
      if (
        owner &&
        (await c.env.DB.prepare("SELECT 1 FROM preview_viewer WHERE id=? AND expires>?")
          .bind(owner, Date.now())
          .first())
      )
        return c.json(await readViewer(c.env.DB, owner));
      owner = crypto.randomUUID();
      await c.env.DB.prepare("INSERT INTO preview_viewer(id,expires,updated) VALUES (?,?,?)")
        .bind(owner, Date.now() + 86400000, Date.now())
        .run();
      setCookie(c, cookie, owner, {
        httpOnly: true,
        sameSite: "Strict",
        path: prefix,
        maxAge: 86400,
      });
      c.executionCtx.waitUntil(cleanMedia(c.env));
      return c.json(await readViewer(c.env.DB, owner));
    }
    if (!owner) throw new Rejection("unauthenticated");
    const state = await readViewer(c.env.DB, owner);
    if (route === "/me/sections") {
      if (nextStep(state)) throw new Rejection("forbidden");
      if (method === "GET") {
        const row = await c.env.DB.prepare(
          "SELECT version,enabled FROM preview_sections WHERE owner=?",
        )
          .bind(owner)
          .first<{ version: number; enabled: string }>();
        return c.json(
          row
            ? sections.parse({ version: row.version, enabled: JSON.parse(row.enabled) })
            : emptySections(),
        );
      }
      if (method === "PUT") {
        const { version, enabled } = sections.parse(await readJson(req));
        const result = await (version === 0
          ? c.env.DB.prepare(
              "INSERT OR IGNORE INTO preview_sections(owner,version,enabled) VALUES (?,1,?)",
            ).bind(owner, JSON.stringify(enabled))
          : c.env.DB.prepare(
              "UPDATE preview_sections SET version=version+1,enabled=? WHERE owner=? AND version=?",
            ).bind(JSON.stringify(enabled), owner, version)
        ).run();
        if (!result.meta.changes) throw new Rejection("stale");
        return c.json({ version: version + 1, enabled });
      }
    }
    if (person && route === "/availability/day" && method === "GET") {
      if (nextStep(state)) throw new Rejection("forbidden");
      return c.json(await sharedDay(c.env.DB, person, req));
    }
    if (route === "/availability/compare" && method === "POST") {
      if (nextStep(state)) throw new Rejection("forbidden");
      return c.json(
        person
          ? await compareAccounts(c.env.DB, person, req)
          : await compare(c.env.DB, owner, req, state.version),
      );
    }
    if (route === "/messages" && method === "POST") {
      if (nextStep(state)) throw new Rejection("forbidden");
      return c.json(
        person
          ? await messages(c.env.DB, "network", req, (await network(c.env.DB, person)).graph)
          : await messages(c.env.DB, owner, req),
      );
    }
    if (route === "/me/social") {
      if (nextStep(state)) throw new Rejection("forbidden");
      return c.json(
        person ? await connections(c.env.DB, person, req) : await social(c.env.DB, owner, req),
      );
    }
    if (route === "/me/academic") {
      if (nextStep(state)) throw new Rejection("forbidden");
      return c.json(await timetable(c.env.DB, owner, req));
    }
    if (route === "/me/calendar") {
      if (nextStep(state)) throw new Rejection("forbidden");
      return c.json(
        await calendar(
          c.env.DB,
          owner,
          req,
          person && method === "GET" ? (await network(c.env.DB, person)).graph : undefined,
        ),
      );
    }
    if (route === "/exit" && method === "POST") {
      await c.env.DB.batch([
        c.env.DB.prepare("UPDATE preview_viewer SET expires=0 WHERE id=?").bind(owner),
        c.env.DB.prepare("DELETE FROM preview_dm WHERE owner=?").bind(owner),
      ]);
      deleteCookie(c, cookie, { path: prefix });
      c.executionCtx.waitUntil(cleanMedia(c.env));
      return c.json({ closed: true });
    }
    if (method === "GET") {
      if (route === "/me/onboarding") return c.json(state);
      if (route === "/me/home" && !nextStep(state)) return c.json({ name: state.name });
      if (route.startsWith("/avatars/"))
        return serveImage(c.env, owner, z.uuid().parse(route.slice(9)));
    }
    if (route === "/me/profile/image" && ["POST", "DELETE"].includes(method)) {
      const version = z.coerce.number().int().positive().parse(req.headers.get("If-Match"));
      const operation = z.uuid().parse(req.headers.get("Idempotency-Key"));
      const updated = await changeImage(c.env, owner, req, version, operation);
      c.executionCtx.waitUntil(cleanMedia(c.env));
      return c.json(updated);
    }
    if (
      (method === "PATCH" && ["/me/profile", "/me/settings"].includes(route)) ||
      (method === "POST" && route === "/me/onboarding/complete")
    ) {
      const input = edit.parse(await readJson(req));
      if (
        (input.step === "review") !== (method === "POST") ||
        (input.step === "profile") !== (route === "/me/profile")
      )
        throw new Rejection("invalid");
      return c.json(await persist(c.env.DB, owner, input));
    }
    throw new Rejection("not_found");
  });
  return app;
}
export default workspace();
