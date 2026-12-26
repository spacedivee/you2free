import { z } from "zod";
import { SampleChat } from "../../../shared/messages";
import { applyEdit, blank, type Edit, snapshot } from "../../../shared/setup";
import { ApiError, bindAccount, publicApp, request } from "./api";
export const privateAccount =
  publicApp ||
  (location.hostname.startsWith("you2free-private.") && location.hostname.endsWith(".workers.dev"));
export const local = privateAccount || location.hostname === "127.0.0.1";
const headers = { "X-YouFree-Preview": "local" };
const path = "preview/";
export const chat = new SampleChat();
export const guestEvents = new Map<string, import("../../../shared/calendar").RecordItem>();
export const guestAcademic: { value?: import("../../../shared/academic").Academic } = {};
export const guestSocial: { value?: import("../../../shared/social").Demo } = {};
let memory = blank();
let photo = "";
export const avatarUrl = (id: string) => (local ? "/api/v1/preview/avatars/" + id : photo);
export async function start(signal: AbortSignal) {
  if (publicApp) {
    const me = await request("../auth/me", z.object({ person: z.string() }), signal);
    bindAccount(me.person);
  }
  return local ? request(path + "start", snapshot, signal, { method: "POST", headers }) : memory;
}
export async function read(signal: AbortSignal) {
  return local ? request(path + "me/onboarding", snapshot, signal) : memory;
}
export async function save(input: Edit) {
  if (!local) {
    const next = applyEdit(memory, input, Date.now());
    if (!next) throw new ApiError(412, "stale");
    memory = next;
    return memory;
  }
  const route =
    input.step === "profile"
      ? "profile"
      : input.step === "review"
        ? "onboarding/complete"
        : "settings";
  return request(path + "me/" + route, snapshot, new AbortController().signal, {
    method: input.step === "review" ? "POST" : "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}
export async function changePhoto(file: Blob | null, version: number) {
  if (!local) {
    if (version !== memory.profileVersion) throw new ApiError(412, "stale");
    if (photo) URL.revokeObjectURL(photo);
    photo = file ? URL.createObjectURL(file) : "";
    memory = { ...memory, avatar: file ? crypto.randomUUID() : null, profileVersion: version + 1 };
    return memory;
  }
  return request(path + "me/profile/image", snapshot, new AbortController().signal, {
    method: file ? "POST" : "DELETE",
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "If-Match": String(version),
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: file,
  });
}
export async function exitPreview() {
  if (publicApp)
    return (
      await request(
        "../auth/logout",
        z.object({ ok: z.literal(true), legacy: z.boolean() }),
        new AbortController().signal,
        { method: "POST" },
      )
    ).legacy;
  if (local && !privateAccount)
    await request(
      path + "exit",
      z.object({ closed: z.literal(true) }),
      new AbortController().signal,
      { method: "POST", headers },
    );
  if (photo) URL.revokeObjectURL(photo);
  photo = "";
  guestSocial.value = undefined;
  chat.clear();
  guestEvents.clear();
  guestAcademic.value = undefined;
  memory = blank();
}
