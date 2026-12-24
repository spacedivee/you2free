import { z } from "zod";
import { failure, Rejection, readJson } from "../../backend/src/middleware/problem";
import { input, list, range } from "./contracts";
import { service } from "./service";

const path = "/api/v1/fixtures";
const actorSchema = z.enum(["alpha", "beta"]);
async function handle(req: Request, db: D1Database, requestId: string) {
  const url = new URL(req.url);
  const id =
    url.pathname === path
      ? null
      : url.pathname.startsWith(path + "/")
        ? z.uuid().parse(url.pathname.slice(path.length + 1))
        : "";
  if (id === "") throw new Rejection("not_found");
  const allow = id ? "GET, PUT, DELETE" : "GET, POST";
  if (!allow.split(", ").includes(req.method))
    return failure("method_not_allowed", requestId, { Allow: allow });
  const actor = actorSchema.safeParse(req.headers.get("X-Test-Actor"));
  if (!actor.success) throw new Rejection("unauthenticated");
  const api = service(db, actor.data, Date.now());
  if (!id && req.method === "GET") {
    const params = url.searchParams;
    if ([...params.keys()].length !== 1 || !params.has("range") || url.search.length > 1024)
      throw new Rejection("malformed");
    const r = range.parse(JSON.parse(params.get("range") ?? ""));
    const { data, next } = await api.list(r);
    return Response.json(list.parse({ data, next }));
  }
  if (url.search) throw new Rejection("malformed");
  if (!id) {
    const key = z.uuid().parse(req.headers.get("Idempotency-Key"));
    const result = await api.create(key, input.parse(await readJson(req)));
    return Response.json(
      { data: result.data },
      { status: result.created ? 201 : 200, headers: { Location: path + "/" + result.data.id } },
    );
  }
  if (req.method === "GET") {
    const data = await api.find(id);
    if (!data) throw new Rejection("not_found");
    return Response.json({ data });
  }
  const version = Number(
    z
      .string()
      .regex(/^"[1-9][0-9]{0,14}"$/)
      .parse(req.headers.get("If-Match"))
      .slice(1, -1),
  );
  if (req.method === "PUT")
    return Response.json({ data: await api.update(id, version, input.parse(await readJson(req))) });
  await api.remove(id, version);
  return new Response(null, { status: 204 });
}
export default {
  async fetch(req: Request, env: { DB: D1Database }) {
    const requestId = crypto.randomUUID();
    try {
      const res = await handle(req, env.DB, requestId);
      res.headers.set("X-Request-Id", requestId);
      res.headers.set("Cache-Control", "no-store");
      return res;
    } catch (e) {
      return failure(
        e instanceof Rejection
          ? e.code
          : e instanceof z.ZodError
            ? "invalid"
            : e instanceof SyntaxError
              ? "malformed"
              : "unavailable",
        requestId,
      );
    }
  },
};
