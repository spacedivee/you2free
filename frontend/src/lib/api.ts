import { base, health, ready } from "../../../shared/api";
export async function probe(endpoint: "health" | "ready", signal: AbortSignal) {
  try {
    const response = await fetch(base + "/" + endpoint, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: "no-store",
      redirect: "error",
    });
    if (!response.ok) return false;
    return (endpoint === "health" ? health : ready).safeParse(await response.json()).success;
  } catch {
    return false;
  }
}
