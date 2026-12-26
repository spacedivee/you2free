import { expect, type Page, test } from "@playwright/test";
import { applyEdit, blank, edit } from "../../shared/setup";

test("private sessions refresh clean forms and preserve unsaved changes", async ({
  page,
  browser,
}) => {
  const origin = "https://you2free-private.test.workers.dev";
  let saved = {
    ...blank(),
    name: "First",
    completed: Date.now(),
    school: "none" as const,
    timezone: "UTC",
    notifications: false,
    visible: false,
    sharing: false,
    discovery: false,
  };
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 } });
  async function open(device: Page) {
    await device.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (!url.pathname.startsWith("/api/")) {
        const path = url.pathname.startsWith("/assets/") ? url.pathname : "/index.html";
        return route.fulfill({ path: "dist/client" + path });
      }
      if (url.pathname.endsWith("/sync"))
        return route.fulfill({ json: { stamp: String(saved.profileVersion) } });
      if (req.method() === "PATCH") {
        const updated = applyEdit(saved, edit.parse(req.postDataJSON()), Date.now());
        if (!updated) return route.fulfill({ status: 412, json: {} });
        saved = { ...saved, name: updated.name, profileVersion: updated.profileVersion };
      }
      return route.fulfill({ json: saved });
    });
    await device.goto(origin + "/profile/edit");
    await expect(device.getByLabel("Display name")).toHaveValue("First");
  }
  async function save(name: string) {
    await page.getByLabel("Display name").fill(name);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  try {
    await open(page);
    await open(phone);
    await save("Second");
    await phone.evaluate(() => window.dispatchEvent(new Event("focus")));
    const field = phone.getByLabel("Display name");
    await expect(field).toHaveValue("Second");
    await field.fill("Draft");
    await page.getByRole("button", { name: "Edit profile" }).click();
    await save("Third");
    await phone.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(field).toHaveValue("Draft");
    await phone.getByRole("button", { name: "Save changes" }).click();
    await expect(phone.getByText(/A newer version was saved/)).toBeVisible();
    await phone.getByText("Review saved version").click();
    await phone.getByText("Use saved version").click();
    await expect(field).toHaveValue("Third");
  } finally {
    await phone.close();
  }
});
