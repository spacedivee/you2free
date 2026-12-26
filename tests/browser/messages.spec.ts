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
}
for (const local of [true, false])
  test("75/J05/001 temporary messages " + (local ? "D1" : "guest"), async ({ page }) => {
    test.setTimeout(65000);
    const traffic: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("/api/")) traffic.push(r.url());
    });
    await page.goto(local ? "/" : "http://localhost:8893/");
    await setup(page);
    const btn = (name: string | RegExp) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    const open = () => page.getByRole("link", { name: "Messages", exact: true }).click();
    await open();
    await btn("Maya Roy").click();
    const composer = page.getByRole("textbox", { name: "Message" });
    const sample = "Lunch at the park? <b>Demo</b>";
    await composer.fill(sample);
    await btn("Send").click();
    await expect(page.getByText(sample)).toHaveCount(1);
    await expect(page.getByText("Awaiting view")).toBeVisible();
    const actor = page.getByLabel("Viewing as");
    await actor.selectOption("p2");
    await expect(btn(/Alex Chen.*1 unread/)).toBeVisible();
    await btn(/Demo inbox/).click();
    await expect(btn("Messages · 1 unread")).toBeVisible();
    await expect(page.getByText(sample)).toHaveCount(0);
    await btn("Messages · 1 unread").click();
    await btn(/Alex Chen.*1 unread/).click();
    await expect(page.getByText(/View recorded/)).toBeVisible();
    if (local) {
      await page.reload();
      await btn("Alex Chen").click();
      await expect(page.getByText(/View recorded/)).toBeVisible();
      await expect(page.getByText(sample)).toHaveCount(1);
    }
    await composer.fill("Sure, see you there!");
    await composer.press("Control+Enter");
    await expect(page.getByText("Sure, see you there!")).toBeVisible();
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 920 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (local)
        await page.screenshot({
          path: "dist/test-only/messages-" + width + ".png",
          fullPage: true,
        });
    }
    await actor.selectOption("p1");
    await btn(/Maya Roy.*1 unread/).click();
    await expect(page.getByText(/View recorded/)).toHaveCount(2);
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
      "Lunch at the park",
    );
    await page.getByText("Safety", { exact: true }).click();
    page.once("dialog", (d) => d.accept());
    await btn("Block").click();
    await expect(page.getByText(sample)).toHaveCount(0);
    await expect(btn("Maya Roy")).toHaveCount(0);
    if (!local) expect(traffic).toEqual([]);
  });
test("D1 retries, viewport receipts and stale generation denial", async ({ page }) => {
  test.setTimeout(55000);
  await page.goto("/");
  await setup(page);
  await page.getByRole("link", { name: "Messages", exact: true }).click();
  await page.getByRole("heading", { name: "Messages" }).waitFor();
  const headers = { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" };
  const post = (data: object) => page.request.post("/api/v1/preview/messages", { headers, data });
  const send = {
    kind: "send",
    revision: 0,
    peer: "p2",
    edge: "a",
    id: crypto.randomUUID(),
    body: "Marker 1",
  };
  const retry = await Promise.all([post(send), post(send)]);
  expect(retry.map((r) => r.status())).toEqual([200, 200]);
  expect((await post({ ...send, body: "Changed" })).status()).toBe(409);
  expect((await post({ ...send, peer: "p3" })).status()).toBe(404);
  for (let i = 2; i <= 12; i++)
    expect((await post({ ...send, id: crypto.randomUUID(), body: "Marker " + i })).status()).toBe(
      200,
    );
  const actor = page.getByLabel("Viewing as");
  await actor.selectOption("p2");
  await page.getByRole("button", { name: /Alex Chen.*12 unread/ }).click();
  const history = { kind: "history", revision: 1, peer: "p1", edge: "a" };
  await expect(page.getByText(/View recorded/).last()).toBeVisible();
  const result = await post(history);
  expect(result.headers()["cache-control"]).toContain("no-store");
  const { rows } = await result.json();
  expect(rows).toHaveLength(12);
  expect(rows[0].seen).toBeNull();
  const last = rows[11];
  expect(last.expires - last.seen).toBe(86400000);
  const seen = { ...history, kind: "seen", ids: [last.id] };
  await Promise.all([post(seen), post(seen)]);
  expect((await (await post(history)).json()).rows[11].seen).toBe(last.seen);
  await page.getByText("Safety", { exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Block", exact: true }).click();
  await expect(page.getByRole("log")).toHaveCount(0);
  expect((await post(history)).status()).toBe(404);
  expect((await post({ ...history, revision: 2 })).status()).toBe(404);
});
