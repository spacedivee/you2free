import { Camera, Trash2, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { avatarUrl } from "../lib/preview";
export function Avatar({ id }: { id: string | null }) {
  const [broken, setBroken] = useState("");
  return (
    <span className="avatar">
      {id && id !== broken ? (
        <img src={avatarUrl(id)} width="88" height="88" alt="" onError={() => setBroken(id)} />
      ) : (
        <UserRound size={39} strokeWidth={1.5} aria-hidden="true" />
      )}
    </span>
  );
}
// Check the declared container and animation chunks before decoding.
function staticRaster(type: string, data: DataView) {
  if (data.byteLength < 12) return false;
  if (type === "image/jpeg") return data.getUint16(0) === 0xffd8 && data.getUint8(2) === 0xff;
  const webp = type === "image/webp";
  if (
    webp
      ? data.getUint32(0) !== 0x52494646 || data.getUint32(8) !== 0x57454250
      : data.getUint32(0) !== 0x89504e47 || data.getUint32(4) !== 0x0d0a1a0a
  )
    return false;
  for (let i = webp ? 12 : 8; i + 8 <= data.byteLength; ) {
    const tag = data.getUint32(i + (webp ? 0 : 4));
    // APNG acTL and WebP ANIM / ANMF
    if (tag === 0x6163544c || tag === 0x414e494d || tag === 0x414e4d46) return false;
    const size = data.getUint32(i + (webp ? 4 : 0), webp);
    i += size + (webp ? 8 + (size % 2) : 12);
    if (i > data.byteLength) return false;
  }
  return true;
}
async function crop(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5242880)
    throw Error();
  if (!staticRaster(file.type, new DataView(await file.arrayBuffer()))) throw Error();
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const { width: w, height: h } = image;
    if (w > 4096 || h > 4096 || w * h > 16000000) throw Error();
    const size = Math.min(w, h);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 512, 512);
    ctx.drawImage(image, (w - size) / 2, (h - size) / 2, size, size, 0, 0, 512, 512);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b && b.size <= 204800 ? resolve(b) : reject()), "image/jpeg", 0.85),
    );
  } finally {
    image.close();
  }
}
export function Photo({
  id,
  save,
}: {
  id: string | null;
  save: (b: Blob | null) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function pick(file: File | null) {
    setMessage("");
    setBusy(true);
    try {
      const b = file ? await crop(file) : null;
      await save(b);
    } catch {
      setMessage(
        "Photo unchanged. Choose a still JPG, PNG or WebP up to 5 MB, 16 megapixels and 4096 pixels per side.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="photo">
        <Avatar id={id} />
        <div>
          <div className="row">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              aria-label="Profile photo"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void pick(file);
              }}
            />
            <button
              type="button"
              className="outline"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <Camera size={17} />
              {busy ? "Processing…" : id ? "Change photo" : "Add photo"}
            </button>
            {id && (
              <button
                type="button"
                className="bare"
                aria-label="Remove photo"
                disabled={busy}
                onClick={() => pick(null)}
              >
                <Trash2 size={17} />
              </button>
            )}
          </div>
          <small>Optional · JPG, PNG or WebP · 5 MB max</small>
        </div>
      </div>
      {message && <p role="alert">{message}</p>}
    </div>
  );
}
