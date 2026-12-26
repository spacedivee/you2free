import { expect, test } from "@playwright/test";

for (const local of [true, false])
  test("75/J01/001 academic calendar " + (local ? "D1" : "guest"), async ({ page, context }) => {
    test.setTimeout(65000);
    page.setDefaultTimeout(7500);
    const btn = (name: string) => page.getByRole("button", { name, exact: true });
    const combo = (name: string) => page.getByRole("combobox", { name, exact: true });
    const step = () => btn("Continue").click();
    await page.goto(local ? "/academics" : "http://localhost:8893/academics");
    await page.getByLabel("Display name").fill("Sample");
    await step();
    await page.getByText("I’m a CEGEP student").click();
    await page.getByLabel("Search schools").fill("dawson");
    await combo("CEGEP").selectOption({ label: "Dawson College" });
    await step();
    await page.getByText("Profile visibility").waitFor();
    for (const x of await page.getByRole("radio", { name: "No", exact: true }).all())
      await x.check();
    await step();
    await page.getByText("In-app notifications").waitFor();
    await page.getByRole("radio", { name: "No", exact: true }).check();
    await step();
    await btn("Finish setup").click();
    await page.getByRole("link", { name: "Classes" }).click();
    await btn("New semester").click();
    await expect(combo("CEGEP")).toHaveValue("qc104");
    await combo("Term").selectOption("Winter");
    await page.getByLabel("First teaching day").fill("2027-01-20");
    await page.getByLabel("Last teaching day").fill("2027-05-17");
    await btn("Save draft").click();
    await btn("Add class").click();
    await page.getByLabel("Class name").fill("Chemistry");
    await combo("Weekday").selectOption("4");
    await page.getByLabel("Room (optional)").fill("D-209");
    await btn("+ Add meeting").click();
    await combo("Weekday").last().selectOption("5");
    await combo("Meeting type").last().selectOption("Lab");
    await page.getByLabel("Room (optional)").last().fill("B-101");
    await btn("Save class").click();
    await expect(page.getByText("Chemistry", { exact: true })).toBeVisible();
    await page.getByText(/School day changes/).click();
    await page.getByLabel("School date").fill("2027-03-25");
    await combo("Schedule").selectOption("5");
    await btn("Apply change").click();
    await expect(page.getByText(/2027-03-25 · Friday/)).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await btn("Confirm semester").click();
    await expect(btn("Confirm semester")).toHaveCount(0);
    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 860 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (width === 1280 || width === 390)
        await page.screenshot({ path: "dist/test-only/classes-" + width + ".png", fullPage: true });
    }
    if (local) {
      const other = await context.newPage();
      await other.goto("/academics");
      await expect(other.getByText("Chemistry", { exact: true })).toBeVisible();
      const route = "/api/v1/preview/me/academic";
      const draft = await (await other.request.get(route)).json();
      const headers = { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" };
      const operation = crypto.randomUUID();
      const put = (op: string) =>
        other.request.put(route, { headers, data: { operation: op, draft } });
      expect((await put(operation)).status()).toBe(200);
      expect((await put(operation)).status()).toBe(200);
      expect((await put(crypto.randomUUID())).status()).toBe(412);
      await other.close();
    }
    await page.getByRole("link", { name: "Calendar" }).click();
    await btn("Day").click();
    await page.getByLabel("Selected date").fill("2027-03-25");
    const entry = page.locator(".event-chip").filter({ hasText: "B-101" }).first();
    await expect(entry).toBeVisible();
    await entry.click();
    page.once("dialog", (d) => d.accept());
    await btn("Cancel occurrence").click();
    await expect(entry).toHaveCount(0);
    await expect(page.getByText("00:00–24:00 · Free")).toBeVisible();
    await page.getByRole("link", { name: "Classes" }).click();
    await btn("Restore").click();
    await expect(btn("Restore")).toHaveCount(0);
    await page.getByRole("link", { name: "Find Time", exact: true }).click();
    await expect(btn("Plan manually")).toBeVisible();
  });
