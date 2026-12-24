import { Rejection } from "../middleware/problem";
import { readViewer } from "../repositories/preview";

const objectKey = (id: string) => "preview/" + id + ".jpg";
async function derivative(req: Request, images: ImagesBinding) {
  const limit = 1024 * 1024;
  if (!req.body || req.headers.get("content-type") !== "image/jpeg") throw new Rejection("invalid");
  const reader = req.body.getReader();
  const data = new Uint8Array(limit);
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > limit) {
      await reader.cancel();
      throw new Rejection("too_large");
    }
    data.set(value, length);
    length += value.length;
  }
  if (data[0] !== 255 || data[1] !== 216 || data[2] !== 255) throw new Rejection("invalid");
  const source = new Blob([data.slice(0, length)]);
  const info = await images.info(source.stream()).catch(() => null);
  if (
    !info ||
    !("width" in info) ||
    info.width !== 512 ||
    info.height !== 512 ||
    info.format !== "image/jpeg"
  )
    throw new Rejection("invalid");
  const result = await images
    .input(source.stream())
    .transform({ width: 512, height: 512, fit: "cover" })
    .output({ format: "image/jpeg", quality: 82 });
  const bytes = await result.response().arrayBuffer();
  if (bytes.byteLength > 204800) throw new Rejection("too_large");
  const check = await images.info(new Blob([bytes]).stream());
  if (
    !("width" in check) ||
    check.width !== 512 ||
    check.height !== 512 ||
    check.format !== "image/jpeg"
  )
    throw new Rejection("invalid");
  const view = new Uint8Array(bytes);
  for (let i = 0; i < view.length - 1; i++)
    if (view[i] === 255 && [225, 237, 254].includes(view[i + 1])) throw new Rejection("invalid");
  return bytes;
}
export async function cleanMedia(env: Env) {
  const now = Date.now();
  const db = env.DB;
  await db
    .prepare(
      `UPDATE preview_media SET status='retired' WHERE id IN (SELECT id FROM preview_media WHERE status='pending' AND created<? LIMIT 10)`,
    )
    .bind(now - 600000)
    .run();
  const rows = await db
    .prepare(
      `SELECT m.id FROM preview_media m JOIN preview_viewer v ON v.id=m.owner WHERE (m.status='retired' AND v.avatar IS NOT m.id) OR v.expires<=? LIMIT 10`,
    )
    .bind(now)
    .all<{ id: string }>();
  for (const { id } of rows.results) {
    await env.AVATARS.delete(objectKey(id));
    await db.prepare("DELETE FROM preview_media WHERE id=?").bind(id).run();
  }
  await db
    .prepare(
      "DELETE FROM preview_viewer WHERE id IN (SELECT id FROM preview_viewer v WHERE expires<=? AND NOT EXISTS(SELECT 1 FROM preview_media m WHERE m.owner=v.id) LIMIT 10)",
    )
    .bind(now)
    .run();
}
export async function changeImage(
  env: Env,
  owner: string,
  req: Request,
  version: number,
  operation: string,
) {
  const db = env.DB;
  const current = await readViewer(db, owner);
  const removing = req.method === "DELETE";
  if (current.profileVersion !== version) {
    const done = await db
      .prepare("SELECT id FROM preview_media WHERE owner=? AND operation=? AND status='active'")
      .bind(owner, operation)
      .first("id");
    if (
      (!removing && done && current.avatar === done) ||
      (removing && !current.avatar && current.profileVersion === version + 1)
    )
      return current;
    throw new Rejection("stale");
  }
  const id = removing ? null : crypto.randomUUID();
  if (id) {
    const bytes = await derivative(req, env.IMAGES);
    const pending = await db
      .prepare(`INSERT INTO preview_media(id,owner,operation,status,bytes,created)
 SELECT ?,?,?,'pending',?,? WHERE NOT EXISTS(SELECT 1 FROM preview_media WHERE owner=? AND status='pending') ON CONFLICT DO NOTHING`)
      .bind(id, owner, operation, bytes.byteLength, Date.now(), owner)
      .run();
    if (!pending.meta.changes) throw new Rejection("conflict");
    await env.AVATARS.put(objectKey(id), bytes, { httpMetadata: { contentType: "image/jpeg" } });
  }
  const now = Date.now();
  const [result] = await db.batch([
    db
      .prepare(
        `UPDATE preview_viewer SET avatar=?,profile_version=profile_version+1,updated=? WHERE id=? AND profile_version=? AND expires>? AND (? IS NULL OR EXISTS(SELECT 1 FROM preview_media WHERE id=? AND owner=? AND status='pending'))`,
      )
      .bind(id, now, owner, version, now, id, id, owner),
    db
      .prepare(
        `UPDATE preview_media SET status=CASE WHEN id=(SELECT avatar FROM preview_viewer WHERE id=?) THEN 'active' ELSE 'retired' END WHERE owner=? AND (status='active' OR id=?)`,
      )
      .bind(owner, owner, id),
  ]);
  if (!result.meta.changes) throw new Rejection("stale");
  return readViewer(db, owner);
}
export async function serveImage(env: Env, owner: string, id: string) {
  const active = await env.DB.prepare(
    `SELECT m.bytes FROM preview_media m JOIN preview_viewer v ON v.id=m.owner AND v.avatar=m.id WHERE v.id=? AND m.id=? AND v.expires>? AND m.status='active'`,
  )
    .bind(owner, id, Date.now())
    .first("bytes");
  if (!active) throw new Rejection("not_found");
  const obj = await env.AVATARS.get(objectKey(id));
  if (!obj || obj.size !== active) throw new Rejection("not_found");
  return new Response(obj.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(obj.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
