import { expect, type Page, test } from "@playwright/test";
import { menu, setup } from "../support/guest";

async function begin(page: Page) {
  await page.goto("/");
  await setup(page);
  await menu(page, "Find Time");
  await page.getByRole("button", { name: "Plan manually" }).waitFor();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const nav = (name: string) => menu(page, name);
  const role = async (id: string) => {
    const actor = page.getByLabel("Viewing as");
    await actor.selectOption(id);
    await expect(actor).toHaveValue(id);
  };
  const dates = async () => {
    await page.getByLabel("First day").fill("2032-01-05");
    await page.getByLabel("Last day").fill("2032-01-05");
  };
  return { btn, nav, role, dates, dialog: page.getByRole("dialog") };
}

test("75/J03/001 group planning through reschedule, reconfirmation and cancellation", async ({
  page,
}) => {
  test.setTimeout(75000);
  const { nav, btn, role, dates, dialog } = await begin(page);
  await nav("Friends");
  await page.locator(".social aside button").filter({ hasText: "Groups" }).click();
  await page.getByLabel("Group name").fill("Walking club");
  await btn("Create group").click();
  await page.getByLabel("Invite a friend").selectOption("p2");
  page.once("dialog", (d) => d.accept());
  await btn("Send invite").click();
  await btn("Withdraw invite").waitFor();
  await role("p2");
  await btn("Join group").click();
  await btn("Leave group").waitFor();
  await role("p1");
  await nav("Find Time");
  await dates();
  await page.getByLabel("Compare with").selectOption({ label: "Walking club" });
  await btn("Check availability").click();
  await btn("Preview time 1").click();
  await expect(dialog.getByLabel("Maya Roy")).toBeChecked();
  await dialog.getByLabel("Title").fill("River walk");
  await btn("Create & invite").click();
  await page.getByText("Maya Roy · Pending").waitFor();
  await role("p2");
  await btn("Accept").click();
  await btn("View in calendar →").click();
  await page.getByRole("button", { name: /River walk.*Busy/ }).click();
  await role("p1");
  await btn("Edit event & guests").click();
  await dialog.getByLabel("End").fill("2032-01-06T10:00");
  await dialog.getByLabel("Start").fill("2032-01-06T09:00");
  page.once("dialog", (d) => d.accept());
  await btn("Save changes").click();
  await page.getByText(/Maya Roy · Reconfirm/).waitFor();
  await role("p2");
  await btn("View in calendar →").click();
  const schedule = async () =>
    (
      await (
        await page.request.get(
          "/api/v1/preview/me/calendar?start=2032-01-05&end=2032-01-07&zone=America%2FToronto",
        )
      ).json()
    ).slots;
  expect(await schedule()).toMatchObject([
    { item: { title: "River walk", start: "2032-01-06", status: "Tentative" } },
  ]);
  await page.getByRole("button", { name: /River walk.*Tentative/ }).click();
  await btn("Accept").click();
  await expect(btn("Accept")).toHaveAttribute("aria-pressed", "true");
  expect(await schedule()).toMatchObject([{ item: { status: "Busy" } }]);
  await role("p1");
  page.once("dialog", (d) => d.accept());
  await btn("Cancel event").click();
  await page.getByText("Cancelled", { exact: true }).waitFor();
  expect(await schedule()).toEqual([]);
  await role("p2");
  expect(await schedule()).toEqual([]);
});

test("75/J04/001 manual plan survives no common time and a host conflict", async ({ page }) => {
  test.setTimeout(60000);
  const { nav, btn, role, dates, dialog } = await begin(page);
  async function plan(title: string) {
    await btn("Plan manually").click();
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByLabel("Start").fill("2032-01-05T10:00");
    await dialog.getByLabel("End").fill("2032-01-05T11:00");
  }
  await plan("Existing plan");
  await btn("Create event").click();
  await page.getByRole("heading", { name: "Existing plan" }).waitFor();
  await nav("Find Time");
  await dates();
  await page.getByLabel("Maya Roy").check();
  await page.getByLabel("From", { exact: true }).fill("10:00");
  await page.getByLabel("Until", { exact: true }).fill("11:00");
  await btn("Check availability").click();
  await page.getByText(/No common free time/).waitFor();
  await plan("Manual invitation");
  await dialog.getByLabel("Maya Roy").check();
  await expect(dialog.getByText(/overlaps your calendar/)).toBeVisible();
  await btn("Create & invite").click();
  await page.getByText("Maya Roy · Pending").waitFor();
  await role("p2");
  await btn("Maybe").click();
  await expect(btn("Maybe")).toHaveAttribute("aria-pressed", "true");
  await role("p1");
  await expect(page.getByText("Maya Roy · Maybe")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Existing plan" })).toBeVisible();
});

test("75/J07/001 preview exit revokes one guest while a separate context stays independent", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const other = await browser.newPage();
  try {
    await begin(page);
    await begin(other);
    const endpoint = "/api/v1/preview/me/social";
    const post = await page.request.post("/api/v1/preview/messages", {
      headers: { "X-YouFree-Preview": "local", Origin: "http://127.0.0.1:8893" },
      data: {
        kind: "send",
        revision: 0,
        peer: "p2",
        edge: "a",
        id: crypto.randomUUID(),
        body: "Only in this preview",
      },
    });
    expect(post.ok()).toBe(true);
    await menu(page, "Settings");
    await page.getByText("Exit preview").click();
    await expect(page.getByText("Preview ended")).toBeVisible();
    expect((await page.request.get(endpoint)).status()).toBe(401);
    expect((await other.request.get(endpoint)).status()).toBe(200);
    await other.getByRole("link", { name: "Messages", exact: true }).click();
    await other.getByRole("button", { name: "Maya Roy" }).click();
    await expect(other.getByText("No messages yet.")).toBeVisible();
  } finally {
    await other.close();
  }
});
