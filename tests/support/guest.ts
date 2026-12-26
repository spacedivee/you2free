import type { Page } from "@playwright/test";

export async function setup(page: Page) {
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

export async function menu(page: Page, name: string) {
  await page.getByRole("link", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Account menu" }).click();
  if (name !== "Settings") await page.getByRole("button", { name, exact: true }).click();
}
