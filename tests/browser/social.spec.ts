import { expect, type Page, test } from "@playwright/test";

async function setup(page: Page) {
  const step = () => page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Display name").fill("Example");
  await step();
  await page.getByText("I’m not a CEGEP student").click();
  await step();
  await page.getByText("Profile visibility").waitFor();
  for (const no of await page.getByRole("radio", { name: "No", exact: true }).all())
    await no.check();
  await step();
  await page.getByText("In-app notifications").waitFor();
  await page.getByRole("radio", { name: "No", exact: true }).check();
  await step();
  await page.getByText("Finish setup").click();
  await page.getByRole("link", { name: "Friends", exact: true }).click();
  await page.getByText("Fictional demo").waitFor();
}
for (const local of [true, false])
  test("social workflow " + (local ? "D1" : "guest"), async ({ page }) => {
    test.setTimeout(65000);
    page.setDefaultTimeout(7000);
    const traffic: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("/api/")) traffic.push(r.url());
    });
    await page.goto(local ? "/friends" : "http://localhost:8893/friends");
    await setup(page);
    const btn = (name: string) => page.getByRole("button", { name, exact: true });
    const tab = (name: string) =>
      page.locator(".social aside button").filter({ hasText: name }).click();
    const actor = page.getByRole("combobox", { name: "Viewing as" });
    await page.getByRole("button", { name: /Demo inbox/ }).click();
    await btn("Mark read").click();
    await btn("Dismiss").click();
    await expect(page.getByText("Nothing new in this inbox.")).toBeVisible();
    await tab("Requests");
    await btn("Accept").click();
    await expect(page.getByText("No incoming requests.")).toBeVisible();
    await tab("Classmates");
    await btn("Enable demo discovery").click();
    await expect(page.getByText("You may share a class")).toHaveCount(2);
    await page.getByRole("article").filter({ hasText: "Jules" }).getByText("Dismiss").click();
    await expect(page.getByText("You may share a class")).toHaveCount(1);
    await tab("Friends");
    await page.getByLabel("Exact username").fill("@SAM.S");
    await btn("Find").click();
    await btn("Add friend").click();
    await expect(btn("Cancel request")).toBeVisible();
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (width === 1440 || width === 390)
        await page.screenshot({ path: "dist/test-only/social-" + width + ".png", fullPage: true });
    }
    await actor.selectOption("p6");
    await tab("Requests");
    await btn("Accept").click();
    await expect(page.getByText("No incoming requests.")).toBeVisible();
    await tab("Groups");
    await page.getByLabel("Group name").fill("Weekend crew");
    await btn("Create group").click();
    await page.getByLabel("Invite a friend").selectOption("p1");
    page.once("dialog", (d) => d.accept());
    await btn("Send invite").click();
    await expect(btn("Withdraw invite")).toBeVisible();
    await actor.selectOption("p1");
    await btn("Join group").click();
    await expect(btn("Leave group")).toBeVisible();
    if (local) {
      await page.reload();
      await expect(btn("Leave group")).toBeVisible();
    } else {
      expect(traffic).toEqual([]);
      await page.reload();
      await expect(page.getByLabel("Display name")).toHaveValue("");
    }
  });
test("local social simulation is a private atomic guest snapshot", async ({ page, browser }) => {
  const url = "/api/v1/preview/me/social";
  await page.goto("/");
  await page.getByLabel("Display name").waitFor();
  expect((await page.request.get(url)).status()).toBe(403);
  await setup(page);
  const headers = { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" };
  const operation = crypto.randomUUID();
  const data = { revision: 0, operation, command: { action: "accept", who: "p3", id: "c" } };
  const post = (patch: object) => page.request.post(url, { headers, data: { ...data, ...patch } });
  expect((await post({})).status()).toBe(200);
  expect((await post({})).status()).toBe(200);
  expect((await post({ operation: crypto.randomUUID() })).status()).toBe(412);
  const resp = await page.request.get(url);
  expect(resp.headers()["cache-control"]).toContain("no-store");
  expect((await resp.json()).friends).toHaveLength(2);
  const other = await browser.newPage();
  await other.goto("/");
  await setup(other);
  expect((await (await other.request.get(url)).json()).friends).toHaveLength(1);
  await other.close();
});
