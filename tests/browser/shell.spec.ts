import { expect, test } from "@playwright/test";

for (const width of [375, 1280]) {
  test("status and keyboard at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto("/status/details");
    await page.reload();
    await expect(page.getByRole("heading")).toHaveText("All systems ready");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    await expect(page.getByText(/import|export/i)).toHaveCount(0);
    expect(requests.some((url) => /archive|export|import/i.test(url))).toBe(false);
    await page.context().setOffline(true);
    await expect(page.getByRole("heading")).toHaveText("Offline");
    await page.context().setOffline(false);
    await expect(page.getByRole("heading")).toHaveText("All systems ready");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button")).toBeFocused();
    await page.route("**/api/v1/ready", (route) => route.fulfill({ status: 503 }));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading")).toHaveText("Connection issue");
    await page.unroute("**/api/v1/ready");
    await page.getByRole("button").click();
    await expect(page.getByRole("heading")).toHaveText("All systems ready");
  });
}
test("routing and headers", async ({ request, page }) => {
  for (const action of ["register", "login", "recover", "password", "logout", "logout-all"]) {
    const res = await request.post("/api/v1/auth/" + action, { data: {} });
    expect(res.status()).toBe(404);
    expect(res.headers()["set-cookie"]).toBeUndefined();
  }
  const home = await request.get("/");
  expect(home.headers()["content-security-policy"]).toContain("frame-ancestors");
  expect(home.headers()["cache-control"]).toContain("no-cache");
  const asset = (await home.text()).match(/\/assets\/index-[\w-]+\.js/)?.[0];
  expect((await request.get(asset ?? "/")).headers()["cache-control"]).toContain("immutable");
  expect((await request.get("/assets/missing.js")).status()).toBe(404);
  for (const path of [
    "/api",
    "/api/v1/import",
    "/api/v1/export",
    "/api/v1/fixtures",
    "/api/v1/me",
    "/api/v1/auth/session",
    "/api/v1/admin/reports",
    "/api/v1/calendar/events",
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    expect(response?.headers()["content-type"]).toContain("application/problem+json");
    expect(response?.headers()["cache-control"]).toBe("no-store");
    expect(await response?.json()).toMatchObject({ code: "not_found" });
  }
});
