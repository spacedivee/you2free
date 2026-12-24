import { type Code, errors } from "../../../shared/problems";
export function failure(code: Code, requestId: string, headers?: HeadersInit) {
  const [status, title] = errors[code];
  const response = Response.json(
    { type: "urn:youfree:" + code, title, status, detail: title, code, requestId },
    { status, headers },
  );
  response.headers.set("Content-Type", "application/problem+json");
  response.headers.set("X-Request-Id", requestId);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
export class Rejection extends Error {
  constructor(public code: Code) {
    super(code);
  }
}
export async function readJson(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new Rejection("media_type");
  const limit = 4096;
  if (Number(req.headers.get("content-length")) > limit) throw new Rejection("too_large");
  const reader = req.body?.getReader();
  if (!reader) throw new Rejection("malformed");
  const bytes = new Uint8Array(limit);
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > limit) {
      await reader.cancel();
      throw new Rejection("too_large");
    }
    bytes.set(value, size);
    size += value.length;
  }
  try {
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    ) as unknown;
  } catch {
    throw new Rejection("malformed");
  }
}
