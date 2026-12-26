import type { z } from "zod";
import { base, health, ready } from "../../../shared/api";
import { type Code, problem } from "../../../shared/problems";
export const publicApp =
  typeof location !== "undefined" &&
  location.hostname.startsWith("you2free-app.") &&
  location.hostname.endsWith(".workers.dev");
let person = "";
export function bindAccount(id: string) {
  person = id;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: Code | "network" | "bad_response",
    public requestId?: string,
  ) {
    super(code);
  }
}
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  init: RequestInit = {},
): Promise<T> {
  try {
    const headers = new Headers(init.headers);
    if (publicApp && person) headers.set("X-YouFree-Account", person);
    const response = await fetch(base + "/" + path, {
      ...init,
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: "no-store",
      redirect: "error",
      mode: "same-origin",
    });
    const type = response.headers.get("content-type")?.split(";")[0];
    const json =
      type === "application/json" || type === "application/problem+json"
        ? await response.json().catch(() => null)
        : null;
    if (!response.ok) {
      if (publicApp && response.status === 401 && person) location.replace("/exit");
      const parsed = problem.safeParse(json);
      throw new ApiError(
        response.status,
        parsed.success && parsed.data.status === response.status
          ? parsed.data.code
          : response.status === 503
            ? "unavailable"
            : "bad_response",
        response.headers.get("x-request-id") ?? undefined,
      );
    }
    const data = schema.safeParse(json);
    if (!data.success) throw new ApiError(response.status, "bad_response");
    return data.data;
  } catch (error) {
    if (signal.aborted || error instanceof ApiError) throw error;
    throw new ApiError(0, "network");
  }
}
export const probes = {
  health: (signal: AbortSignal) => request("health", health, signal),
  ready: (signal: AbortSignal) => request("ready", ready, signal),
};
