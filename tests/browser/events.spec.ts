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
  test("event lifecycle " + (local ? "D1" : "guest"), async ({ page }) => {
    test.setTimeout(75000);
    const requests: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("/api/")) requests.push(r.url());
    });
    await page.goto(local ? "/" : "http://localhost:8893/");
    await setup(page);
    const btn = (name: string) => page.getByRole("button", { name, exact: true });
    const actor = page.getByLabel("Viewing as");
    await page.getByLabel("First day").fill("2032-01-05");
    await page.getByLabel("Last day").fill("2032-01-11");
    await page.getByLabel("Maya Roy").check();
    await btn("Check availability").click();
    await btn("Preview time 1").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Museum afternoon");
    await dialog.getByLabel("Place").fill("Main hall");
    await btn("Create & invite").click();
    await expect(page.getByText("Maya Roy · Pending")).toBeVisible();
    if (local) {
      await page.reload();
      await expect(page.getByText("Maya Roy · Pending")).toBeVisible();
    }
    await actor.selectOption("p2");
    await btn("Maybe").click();
    await expect(btn("Maybe")).toHaveAttribute("aria-pressed", "true");
    await btn("View in calendar →").click();
    const chip = page.getByRole("button", { name: /Museum afternoon.*Tentative/ });
    await expect(chip).toHaveCount(1);
    await chip.click();
    await btn("Accept").click();
    await expect(btn("Accept")).toHaveAttribute("aria-pressed", "true");
    await actor.selectOption("p1");
    await btn("Edit event & guests").click();
    await dialog.getByLabel("Place").fill("West hall");
    page.once("dialog", (d) => d.accept());
    await btn("Save changes").click();
    await expect(page.getByText(/Maya Roy · Reconfirm/)).toBeVisible();
    await actor.selectOption("p2");
    await expect(page.getByText(/Invitation from Alex/)).toBeVisible();
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      if (local)
        await page.screenshot({ path: "dist/test-only/events-" + width + ".png", fullPage: true });
    }
    await btn("Decline").click();
    await expect(btn("Decline")).toHaveAttribute("aria-pressed", "true");
    await actor.selectOption("p1");
    page.once("dialog", (d) => d.accept());
    await btn("Cancel event").click();
    await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
    await actor.selectOption("p2");
    await expect(page.getByText(/Invitation from Alex/)).toBeVisible();
    await expect(btn("Accept")).toHaveCount(0);
    if (!local) expect(requests).toEqual([]);
  });
test("local event creation is atomic across retries and competing edits", async ({ page }) => {
  await page.goto("/");
  await setup(page);
  await page.getByRole("button", { name: "Plan manually" }).waitFor();
  const url = "/api/v1/preview/me/social";
  const headers = { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" };
  const start = Date.UTC(2032, 1, 1);
  const details = {
    title: "Skating",
    start,
    end: start + 3600000,
    zone: "America/Toronto",
    description: "",
    place: "Rink",
  };
  const data = {
    revision: 0,
    operation: crypto.randomUUID(),
    command: { action: "event", event: { kind: "publish", guests: ["p2"], details } },
  };
  const post = (patch: object) => page.request.post(url, { headers, data: { ...data, ...patch } });
  const created = await post({});
  expect(created.status()).toBe(200);
  const id = (await created.json()).events[0].id;
  expect((await (await post({})).json()).events).toHaveLength(1);
  const edit = (place: string) =>
    post({
      revision: 1,
      operation: crypto.randomUUID(),
      command: {
        action: "event",
        event: { kind: "edit", id, guests: ["p2"], ack: true, details: { ...details, place } },
      },
    });
  const outcomes = await Promise.all([edit("Gate A"), edit("Gate B")]);
  expect(outcomes.map((r) => r.status()).sort()).toEqual([200, 412]);
  const latest = await (await page.request.get(url)).json();
  expect(latest.events[0].revision).toBe(2);
  expect(latest.events[0].members).toHaveLength(1);
  expect((await post({})).status()).toBe(412);
});
