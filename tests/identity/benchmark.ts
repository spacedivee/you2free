import { argon2id } from "@noble/hashes/argon2.js";
// Only invoked inside the disposable local benchmark. No caller-supplied input or persisted secrets.
export default {
  async fetch(req: Request) {
    const path = new URL(req.url).pathname;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const sample = crypto.getRandomValues(new Uint8Array(32));
    if (path === "/argon") {
      const output = argon2id(sample, salt, { m: 19456, t: 2, p: 1, dkLen: 32 });
      return Response.json({ bytes: output.byteLength });
    }
    if (path === "/native") {
      const key = await crypto.subtle.importKey("raw", sample, "PBKDF2", false, ["deriveBits"]);
      try {
        const output = await crypto.subtle.deriveBits(
          { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
          key,
          256,
        );
        return Response.json({ bytes: output.byteLength });
      } catch (error) {
        return Response.json({
          unsupported: true,
          reason: error instanceof Error ? error.message.slice(0, 160) : "runtime",
        });
      }
    }
    return new Response(null, { status: 404 });
  },
};
