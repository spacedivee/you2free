import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { runtime, setup } from "../support/storage";

test("two clients reconcile, handle stale edits and discard the old identity", async ({
  browser,
}) => {
  test.setTimeout(60000);
  const mf = runtime();
  const a = await browser.newPage();
  const b = await browser.newPage();
  try {
    const db = await setup(mf);
    let loseReply = true;
    let delay = 300;
    let failRead = 0;
    let attempts = 0;
    const keys: string[] = [];
    async function attach(page: Page) {
      await page.route("**/synthetic", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<div id="root"></div><script type="module" src="/screen.js"></script>',
        }),
      );
      await page.route("**/screen.js", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: readFileSync("dist/test-only/screen.js"),
        }),
      );
      await page.route("**/api/v1/fixtures**", async (route) => {
        const req = route.request();
        const headers = req.headers();
        const method = req.method();
        if (method === "GET" && failRead > 0) {
          failRead--;
          await route.fulfill({ status: 503 });
          return;
        }
        if (method === "POST") {
          attempts++;
          keys.push(headers["idempotency-key"]);
        }
        const res = await mf.dispatchFetch(req.url(), {
          method,
          headers: {
            "content-type": "application/json",
            "x-test-actor": headers["x-test-actor"],
            "if-match": headers["if-match"] ?? "",
            "idempotency-key": headers["idempotency-key"] ?? "",
          },
          body: req.postData() ?? undefined,
        });
        const body = await res.text();
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (method === "POST" && loseReply) {
          loseReply = false;
          await route.abort();
          return;
        }
        await route.fulfill({
          status: res.status,
          contentType: res.headers.get("content-type") ?? "application/json",
          body,
        });
      });
      await page.goto("/synthetic");
    }
    await attach(a);
    await expect(a.getByRole("status")).toHaveText("Loading");
    await expect(a.getByRole("status")).toHaveText("Empty");
    await a.getByLabel("Label").fill("First");
    await a.getByText("Save", { exact: true }).click();
    await expect(a.getByText("Saving")).toBeDisabled();
    await expect(a.getByText("Outcome unknown")).toBeVisible();
    await a.getByText("Reconcile").click();
    await expect(a.getByText("First", { exact: true })).toBeVisible();
    expect(attempts).toBe(2);
    expect(keys[0]).toBe(keys[1]);
    expect(await db.prepare("SELECT count(*) AS n FROM fixture_item").first("n")).toBe(1);
    await attach(b);
    await expect(b.getByText("First", { exact: true })).toBeVisible();
    await b.getByLabel("Label").fill("Draft");
    await a.getByLabel("Label").fill("Second");
    await a.getByText("Save", { exact: true }).click();
    await expect(a.getByText("Second", { exact: true })).toBeVisible();
    await b.getByText("Save", { exact: true }).click();
    await expect(b.getByText(/Conflict/)).toBeVisible();
    await b.getByRole("button", { name: "Reload" }).click();
    await expect(b.getByRole("status")).toHaveText("Refreshing");
    await expect(b.getByText("Second", { exact: true })).toBeVisible();
    await expect(b.getByLabel("Label")).toHaveValue("Draft");
    await b.context().setOffline(true);
    await expect(b.getByRole("status")).toHaveText("Offline");
    await expect(b.getByText("Review changes")).toBeDisabled();
    await b.context().setOffline(false);
    await expect(b.getByRole("status")).toHaveText("Loaded");
    delay = 0;
    failRead = 2;
    await b.getByRole("button", { name: "Reload" }).click();
    await expect(b.getByRole("status")).toHaveText("Read failed");
    await b.getByRole("button", { name: "Reload" }).click();
    await expect(b.getByRole("status")).toHaveText("Loaded");
    delay = 500;
    await b.getByRole("button", { name: "Reload" }).click();
    await expect(b.getByRole("status")).toHaveText("Refreshing");
    await b.getByText("Sign out").click();
    await expect(b.getByRole("status")).toHaveText("Empty");
    await expect(b.getByLabel("Label")).toHaveValue("");
    await expect(b.getByText("Second")).toHaveCount(0);
    expect(
      await b.evaluate(async () => [
        localStorage.length,
        sessionStorage.length,
        (await indexedDB.databases()).length,
      ]),
    ).toEqual([0, 0, 0]);
  } finally {
    await Promise.all([a.close(), b.close()]);
    await mf.dispose();
  }
});
