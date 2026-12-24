// Additional origin and media checks for future JSON writes. CSRF middleware is still required.
export function trustedWrite(req: Request, origin: string) {
  const site = req.headers.get("Sec-Fetch-Site");
  return (
    ["POST", "PUT", "PATCH", "DELETE"].includes(req.method) &&
    new URL(req.url).origin === origin &&
    origin.startsWith("https://") &&
    req.headers.get("Origin") === origin &&
    (!req.headers.has("Sec-Fetch-Site") || site === "same-origin") &&
    req.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() === "application/json"
  );
}
