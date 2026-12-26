import { expect, type Page, test } from "@playwright/test";
import { menu } from "../support/guest";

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
  await expect(page.getByPlaceholder("Search friends")).toBeVisible();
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
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("heading", { name: "Éloise Test" })).toBeVisible();
  await menu(page, "Settings");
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
  await page.getByRole("link", { name: "Profile" }).click();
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
  await menu(page, "Settings");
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
for (const local of [true, false]) {
  test(
    "calendar " + (local ? "local" : "guest") + " views, overlap, exceptions and isolation",
    async ({ page, context }) => {
      test.setTimeout(75000);
      page.setDefaultTimeout(9500);
      const button = (name: string) => page.getByRole("button", { name, exact: true });
      const origin = local ? "http://127.0.0.1:8893" : "http://localhost:8893";
      await page.goto(origin + "/calendar");
      await reachHome(page);
      await menu(page, "Calendar");
      await button("New event").click();
      await page.getByLabel("Event title").fill("Studio");
      await page.getByRole("combobox", { name: "Repeat", exact: true }).selectOption("weekly");
      await page
        .getByRole("combobox", { name: "Category", exact: true })
        .selectOption("academic.lab");
      await button("Save event").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const chips = page.locator(".event-chip").filter({ hasText: "Studio" });
      await expect(chips.first()).toBeVisible();
      await page.screenshot({ path: "dist/test-only/calendar.png", fullPage: true });
      await button("Week").click();
      await expect(chips).toHaveCount(1);
      await button("Day").click();
      await expect(page.getByText(/09:00–10:00 · Busy/)).toBeVisible();
      await page.getByLabel("Filter categories").selectOption("social");
      await expect(chips).toHaveCount(0);
      await expect(page.getByText(/09:00–10:00 · Busy/)).toBeVisible();
      await button("New event").click();
      await page.getByLabel("Event title").fill("Coffee");
      await button("Save anyway").click({ timeout: 6000 });
      await button("Agenda").click();
      await expect(chips).toHaveCount(2);
      await page.setViewportSize({ width: 320, height: 820 });
      await page.screenshot({ path: "dist/test-only/calendar-phone.png", fullPage: true });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        320,
      );
      await chips.first().click();
      page.once("dialog", (dialog) => dialog.accept());
      await button("Cancel occurrence").click();
      await expect(chips).toHaveCount(1);
      await page.getByText("Series exceptions").click();
      await page.getByText(/Studio · .*Cancelled/).click();
      await button("Restore occurrence").click();
      await expect(chips).toHaveCount(2);
      if (local) {
        const second = await context.newPage();
        await second.goto("/calendar");
        await expect(
          second.locator(".event-chip").filter({ hasText: "Studio" }).first(),
        ).toBeVisible();
        await second.close();
      }
      await page.reload();
      if (local) {
        await expect(chips.first()).toBeVisible();
      } else await expect(page.getByLabel("Display name")).toHaveValue("");
    },
  );
}
test("calendar enforces readiness, owner, idempotency and version checks", async ({
  page,
  browser,
}) => {
  const route = "/api/v1/preview/me/calendar";
  const url = route + "?start=2027-02-01&end=2027-02-08&zone=UTC";
  await page.goto("/");
  await expect(page.getByLabel("Display name")).toBeVisible();
  expect((await page.request.get(url)).status()).toBe(403);
  await reachHome(page);
  const value = {
    title: "Test",
    location: "",
    notes: "",
    from: null,
    to: null,
    start: "2027-02-02",
    end: "2027-02-03",
    zone: "UTC",
    status: "Busy",
    category: "personal.work",
    startFold: "ask",
    endFold: "ask",
    rule: null,
  };
  const data = { id: crypto.randomUUID(), action: "save", version: 0, key: null, value };
  const headers = { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" };
  const post = (patch: object) =>
    page.request.post(route, { headers, data: { ...data, ...patch } });
  expect((await post({})).status()).toBe(200);
  expect((await post({})).status()).toBe(200);
  expect((await post({ value: { ...value, title: "Other" } })).status()).toBe(409);
  const snapshot = await (await page.request.get(url)).json();
  expect(snapshot.revision).toBe(1);
  expect(snapshot.slots).toHaveLength(1);
  const other = await browser.newPage();
  await other.goto("/");
  await reachHome(other);
  expect((await (await other.request.get(url)).json()).slots).toHaveLength(0);
  await other.close();
  expect((await post({ version: 1, value: { ...value, title: "Edited" } })).status()).toBe(200);
  expect((await post({ version: 1 })).status()).toBe(412);
  expect((await post({ version: 2, action: "remove", value: null })).status()).toBe(200);
  expect((await (await page.request.get(url)).json()).slots).toHaveLength(0);
});
