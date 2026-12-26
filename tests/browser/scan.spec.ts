import { expect, test } from "@playwright/test";

test("scan a weekly image locally, review and save meetings", async ({ page }) => {
  test.setTimeout(110000);
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const click = (name: string) => btn(name).click();
  await page.getByLabel("Display name").fill("Demo");
  await click("Continue");
  await page.getByText("I’m a CEGEP student").click();
  await page.getByLabel("Search schools").fill("dawson");
  await page
    .getByRole("combobox", { name: "CEGEP", exact: true })
    .selectOption({ label: "Dawson College" });
  await click("Continue");
  await page.getByText("Profile visibility").waitFor();
  for (const x of await page.getByRole("radio", { name: "No", exact: true }).all()) await x.check();
  await click("Continue");
  await page.getByText("In-app notifications").waitFor();
  await page.getByRole("radio", { name: "No", exact: true }).check();
  await click("Continue");
  await click("Finish setup");
  await page.getByPlaceholder("Search friends").waitFor();
  await click("Quick actions");
  await click("Add Classes");
  await btn("Remove Classes").waitFor();
  await page.locator(".moduleRow").first().locator("button").first().click();
  await click("New semester");
  await click("Save draft");
  await page.locator(".scan").waitFor();
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 2110;
    c.height = 1550;
    const g = c.getContext("2d");
    if (!g) throw Error();
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "black";
    g.font = "bold 36px Arial";
    g.textAlign = "center";
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].forEach((v, i) => {
      g.fillText(v, 390 + i * 380, 65);
    });
    g.strokeStyle = "black";
    g.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const y = 100 + i * 118;
      g.font = "30px Arial";
      g.fillText(String(i + 8).padStart(2, "0") + ":00", 105, y + 38);
      g.fillText(String(i + 8).padStart(2, "0") + ":50", 105, y + 98);
      g.strokeRect(10, y, 190, 118);
      for (let j = 0; j < 5; j++) g.strokeRect(200 + j * 380, y, 380, 118);
    }
    g.font = "26px Arial";
    ["Chemistry", "202-NYA-05", "Room 123"].forEach((v, i) => {
      g.fillText(v, 390, 249 + i * 33);
    });
    return c.toDataURL().split(",")[1];
  });
  const uploads: string[] = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") uploads.push(r.url());
  });
  await page.locator(".scan input[type=file]").setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await page.locator(".scan dialog[open], .scan [role=alert]").first().waitFor({ timeout: 100000 });

  const review = page.getByRole("dialog", { name: "Review timetable" });
  await expect(review).toBeVisible();
  expect(uploads).toEqual([]);
  await expect(review.getByLabel("From")).toHaveValue("09:00");
  await expect(review.getByLabel("to", { exact: true })).toHaveValue("09:50");
  await expect(review.getByLabel("Title")).toHaveValue("Chemistry");
  await expect(review.getByLabel("Room")).toHaveValue("123");
  await review.getByLabel("Room").fill("B-101");
  await click("Save 1 meeting");
  await expect(page.getByText("Classes (1)")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Classes (1)")).toBeVisible();
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByRole("link", { name: "Classes", exact: true })).toBeVisible();
});
