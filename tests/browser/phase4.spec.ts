import { expect, type Page, test } from "@playwright/test";

async function step(page: Page) {
  await page.getByRole("button", { name: "Continue", exact: true }).click();
}
async function reachHome(page: Page) {
  await page.getByLabel("Display name", { exact: false }).fill("Éloise Test");
  await page.getByRole("textbox", { name: /Bio/ }).fill("Example bio");
  await step(page);
  await page.getByText("I’m not a CEGEP student").click();
  await step(page);
  await expect(page).toHaveURL(/onboarding\/privacy$/);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  for (const choice of await page.getByRole("radio", { name: "No", exact: true }).all())
    await choice.check();
  await step(page);
  await expect(page).toHaveURL(/onboarding\/preferences$/);
  await page.getByRole("radio", { name: "No", exact: true }).check();
  await step(page);
  await page.getByRole("button", { name: "Finish setup" }).click();
  await expect(page.getByRole("heading", { name: "Find Time" })).toBeVisible();
}
test("profile setup reflows, saves explicit opt-outs and reaches home", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
  for (const width of [1440, 1024, 768, 390, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    if (width === 1440 || width === 390)
      await page.screenshot({ path: "dist/test-only/preview-" + width + ".png", fullPage: true });
  }
  await reachHome(page);
  await page.reload();
  await expect(page.getByText("Welcome, Éloise Test")).toBeVisible();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: /Privacy/ }).click();
  await expect(page.getByRole("radio", { name: "No", checked: true })).toHaveCount(3);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByText("Exit preview").click();
  await expect(page.getByText("Preview ended")).toBeVisible();
  await page.goBack();
  await expect(page.getByText("Éloise Test")).toHaveCount(0);
});
test("local preview isolates images, replaces and removes them", async ({ page, browser }) => {
  test.setTimeout(60000);
  await page.goto("/");
  await expect(page.getByRole("heading")).toHaveText("Set up your profile");
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 560;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#116552";
      ctx.fillRect(0, 0, 560, 600);
    }
    return canvas.toDataURL().split(",")[1];
  });
  const input = page.locator("input[type=file]");
  const file = { name: "test.png", mimeType: "image/png", buffer: Buffer.from(image, "base64") };
  await input.setInputFiles(file);
  const photo = page.locator(".avatar img");
  await expect(photo).toBeVisible({ timeout: 12000 });
  const source = await photo.getAttribute("src");
  if (!source) throw Error("Missing preview");
  const result = await page.request.get(source);
  expect(result.headers()["content-type"]).toBe("image/jpeg");
  expect(result.headers()["cache-control"]).toBe("no-store");
  expect((await result.body()).length).toBeLessThanOrEqual(204800);
  const other = await browser.newContext();
  await other.request.post("/api/v1/preview/start", {
    headers: { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" },
  });
  expect((await other.request.get(source)).status()).toBe(404);
  await other.close();
  await input.setInputFiles({ ...file, buffer: Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(photo).toHaveAttribute("src", source);
  await input.setInputFiles(file);
  await expect(photo).not.toHaveAttribute("src", source);
  expect((await page.request.get(source)).status()).toBe(404);
  await page.getByLabel("Remove photo").click();
  await expect(photo).toHaveCount(0);
});
test("resume and review competing edits before replacing a draft", async ({ page, context }) => {
  await page.goto("/onboarding/review");
  await reachHome(page);
  await page.getByText("Edit profile").click();
  const second = await context.newPage();
  await second.goto("/profile/edit");
  await second.getByLabel("Display name").fill("Draft");
  await page.getByLabel("Display name").fill("Latest");
  await page.getByText("Save changes").click();
  await expect(page.getByRole("heading", { name: "Latest" })).toBeVisible();
  await second.getByText("Save changes").click();
  await second.getByText("Review saved version").click();
  await expect(second.getByLabel("Display name")).toHaveValue("Draft");
  await second.getByText("Use saved version").click();
  await expect(second.getByLabel("Display name")).toHaveValue("Latest");
  await page.getByText("Exit preview").click();
  await expect(second.getByText("Preview ended")).toBeVisible();
});
test("resume with student status and no school", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Display name").fill("Test");
  await step(page);
  await page.getByText("I’m a CEGEP student").click();
  await step(page);
  await expect(page).toHaveURL(/onboarding\/privacy$/);
  await page.reload();
  await expect(page.getByText("Profile visibility")).toBeVisible();
});
test("hosted guest keeps all edits in memory and resets on reload", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (req) => {
    if (req.method() !== "GET" || req.url().includes("/api/")) requests.push(req.url());
  });
  await page.goto("http://localhost:8893/");
  await reachHome(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Set up your profile" })).toBeVisible();
  await expect(page.getByLabel("Display name")).toHaveValue("");
  expect(requests).toEqual([]);
});
