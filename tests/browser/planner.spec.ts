import { expect, type Page, test } from "@playwright/test";
import { menu } from "../support/guest";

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
}
for (const local of [true, false])
  test("Find Time " + (local ? "D1" : "guest"), async ({ page }) => {
    test.setTimeout(65000);
    const traffic: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("/api/")) traffic.push(r.url());
    });
    await page.goto(local ? "/" : "http://localhost:8893/");
    await setup(page);
    await menu(page, "Find Time");
    const btn = (name: string) => page.getByRole("button", { name, exact: true });
    await btn("Plan manually").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Start")).toHaveValue("");
    await btn("Discard draft").click();
    await page.getByLabel("First day").fill("2032-01-05");
    await page.getByLabel("Last day").fill("2032-01-11");
    if (local) {
      const denied = await page.evaluate(async () => {
        const r = await fetch("/api/v1/preview/availability/compare", {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-YouFree-Preview": "local" },
          body: JSON.stringify({
            schemaVersion: 1,
            revision: 0,
            range: { start: "2032-01-05", end: "2032-01-12", zone: "America/Toronto" },
            selection: { participantIds: ["p3"] },
            duration: 60,
            mode: "strict",
            hours: null,
            weekdays: [1],
          }),
        });
        return { cache: r.headers.get("cache-control"), body: await r.json() };
      });
      expect(denied).toMatchObject({
        cache: "no-store",
        body: { complete: false, ids: [], slots: [], windows: [] },
      });
    }
    await page.getByLabel("Maya Roy").check();
    await btn("Check availability").click();
    await expect(btn("Preview time 1")).toBeVisible();
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (local)
        await page.screenshot({ path: "dist/test-only/plan-" + width + ".png", fullPage: true });
    }
    await btn("Preview time 1").click();
    await expect(dialog.getByLabel("Start")).not.toHaveValue("");
    await expect(dialog.getByLabel("Maya Roy")).toBeChecked();
    await dialog.getByLabel("Title").fill("Lunch");
    await btn("Discard draft").click();
    await btn("Check availability").click();
    await expect(btn("Preview time 1")).toBeVisible();
    await page.getByLabel("Duration").fill("720");
    await expect(btn("Preview time 1")).toHaveCount(0);
    await btn("Check availability").click();
    await expect(page.getByText(/No common free time/)).toBeVisible();
    await btn("Plan manually").click();
    await expect(dialog.getByLabel("Title")).toHaveValue("");
    if (!local) expect(traffic).toEqual([]);
  });
