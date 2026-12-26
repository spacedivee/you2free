import { expect, test } from "@playwright/test";
import { setup } from "../support/guest";

test("mobile home, profile schedule and quick actions", async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("http://localhost:8893/");
  await setup(page);
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  await page.getByPlaceholder("Search friends").fill("nobody");
  await expect(page.getByText("No matching friends")).toBeVisible();
  await page.getByPlaceholder("Search friends").clear();
  await btn("Filters").click();
  await btn("Shared schedules").click();
  await expect(page.locator(".friendTile")).toHaveCount(1);
  await btn("Groups").click();
  await btn("Manage groups").click();
  await page.getByLabel("Group name").fill("Lunch club");
  await btn("Create group").click();
  await page.getByLabel("Invite a friend").waitFor();
  await link("Home").click();
  await btn("Groups").click();
  await expect(page.locator(".groupTile")).toContainText("Lunch club");
  await link("Profile").click();
  await btn("Next 7 days").click();
  await expect(btn("Next 7 days")).toHaveAttribute("aria-pressed", "true");
  await btn("Quick actions").click();
  await expect(page).toHaveURL(/\/add$/);
  await btn("Add Classes").click();
  await btn("Remove Classes").waitFor();
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  await dock.getByRole("link", { name: "Classes" }).click();
  await expect(link("Classes")).toHaveAttribute("aria-current", "page");
  await btn("Quick actions").click();
  await btn("Add Find Time").click();
  await btn("Add Groups").click();
  await expect(dock.getByRole("link")).toHaveCount(5);
  await page.setViewportSize({ width: 320, height: 812 });
  for (const item of await dock.locator(":scope > *").all()) {
    const box = await item.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect(box && box.x + box.width).toBeLessThanOrEqual(320);
  }
  await btn("Remove Classes").click();
  await expect(link("Classes")).toHaveCount(0);
  await link("Groups").click();
  await expect(page).toHaveURL(/\/groups$/);
  await link("Find Time").click();
  await expect(page).toHaveURL(/\/plan$/);
  await link("Profile").click();
  await btn("Quick actions").click();
  await btn("Add to calendar").click();
  await page.getByLabel("Event title").fill("Lunch break");
  await btn("Save event").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await link("Profile").click();
  await expect(page.getByText("Lunch break")).toBeVisible();
  await btn("Account menu").click();
  await expect(btn("Privacy")).toBeVisible();
  for (const width of [320, 390, 1065]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
});
