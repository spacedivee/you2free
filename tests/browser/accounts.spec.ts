import { readdirSync, readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";

test("passkey signup, two users, friendship, private messages and returning sign-in", async ({
  browser,
}) => {
  test.setTimeout(120000);
  const HOST = "you2free-app.example.workers.dev",
    origin = "https://" + HOST;
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "dist/test-only/accounts.js",
      compatibilityDate: "2026-12-17",
      d1Databases: ["DB"],
      bindings: { HOST, TARGET: "accounts" },
      ratelimits: { AUTH_LIMIT: { namespace_id: "17", simple: { limit: 90, period: 60 } } },
    }),
  );
  const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
  try {
    const db = await mf.getD1Database("DB");
    for (const file of readdirSync("database/preview").sort()) {
      const sql = readFileSync("database/preview/" + file, "utf8");
      await db.batch(
        sql
          .split(";")
          .filter((x) => x.trim())
          .map((x) => db.prepare(x)),
      );
    }
    async function join(name: string) {
      const p = await browser.newPage();
      p.setDefaultTimeout(15000);
      const device = await p.context().newCDPSession(p);
      await device.send("WebAuthn.enable");
      await device.send("WebAuthn.addVirtualAuthenticator", {
        options: {
          protocol: "ctap2",
          transport: "internal",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      });
      await p.route("**/*", async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        if (url.pathname === "/ufree.svg") return route.fulfill({ path: "dist/client/ufree.svg" });
        if (!url.pathname.startsWith("/api/"))
          return route.fulfill({
            path:
              "dist/client" + (url.pathname.startsWith("/assets/") ? url.pathname : "/index.html"),
          });
        const res = await mf.dispatchFetch(req.url(), {
          method: req.method(),
          headers: await req.allHeaders(),
          body: req.postData(),
        });
        const body = await res.text();

        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers.entries()),
          body,
        });
      });
      await p.goto(origin);
      await expect(p.getByRole("heading", { name: "UFree?" })).toBeVisible();
      await button(p, "Create account").click();
      await p.getByPlaceholder("your_name").fill(name);
      await p
        .getByRole("dialog")
        .getByRole("button", { name: "Create account", exact: true })
        .click();
      await p.getByLabel("Display name").fill(name);
      const next = () => button(p, "Continue").click();
      await next();
      await p.getByText("I’m not a CEGEP student").click();
      await next();
      await p.getByText("Profile visibility").waitFor();
      for (const yes of await p.getByRole("radio", { name: "Yes", exact: true }).all())
        await yes.check();
      await next();
      await p.getByText("In-app notifications").waitFor();
      await p.getByRole("radio", { name: "Yes", exact: true }).check();
      await next();
      await button(p, "Finish setup").click();
      await button(p, "Add friends").waitFor();
      await button(p, "Create manually").click();
      await p.getByRole("dialog", { name: "New semester" }).waitFor();
      await p.goto(origin);
      await button(p, "Add friends").waitFor();
      await expect(p.locator(".friendTile")).toHaveCount(0);
      return p;
    }
    const a = await join("Robin"),
      b = await join("Rowan");
    await a.goto(origin + "/add");
    await button(a, "Add Classes").click();
    await button(a, "Remove Classes").waitFor();
    await a.goto(origin + "/friends");
    await a.getByLabel("Exact username").fill("rowan");
    await button(a, "Find").click();
    await button(a, "Add friend").click();
    await button(a, "Cancel request").waitFor();
    await b.goto(origin + "/requests");
    await button(b, "Accept").click();
    await expect(button(b, "Accept")).toHaveCount(0);
    await b.goto(origin + "/messages");
    await button(b, "Robin").click();
    await b.getByRole("textbox", { name: "Message" }).fill("Meet at noon?");
    await button(b, "Send").click();
    await b.getByText("Meet at noon?").waitFor();
    await a.goto(origin + "/messages");
    await a.getByRole("button", { name: /Rowan/ }).click();
    await a.getByText("Meet at noon?").waitFor();
    await b.goto(origin + "/friends");
    b.once("dialog", (d) => d.accept());
    await button(b, "Share availability").click();
    await button(b, "Stop sharing").waitFor();
    await a.goto(origin + "/plan");
    await a.getByLabel("Rowan").check();
    await button(a, "Check availability").click();
    await button(a, "Preview time 1").click();
    await a.getByLabel("Title").fill("Coffee together");
    await button(a, "Create & invite").click();
    await a.getByText("Rowan · Pending").waitFor();
    await b.goto(origin + "/events");
    await b.getByText("Coffee together").waitFor();
    await button(b, "Accept").click();
    await expect(button(b, "Accept")).toHaveAttribute("aria-pressed", "true");
    await a.goto(origin + "/settings");
    await button(a, "Sign out").click();
    await button(a, "Sign in").click();
    await button(a, "Sign in with passkey").click();
    await button(a, "Show everyone").click();
    await a.getByRole("button", { name: /Rowan/ }).click();
    await button(a, "Find time").waitFor();
    await a.getByLabel("Day", { exact: true }).selectOption({ label: "Tuesday" });
    await a.getByLabel("Time", { exact: true }).fill("11:30");
    await expect(a.getByLabel("Current time")).not.toBeChecked();
    await a.getByLabel("Current time").check();
    await button(a, "Open main menu").click();
    await expect(a.getByRole("link", { name: "Classes", exact: true })).toBeVisible();
    await expect(b.getByRole("link", { name: "Classes", exact: true })).toHaveCount(0);
    await a.close();
    await b.close();
  } finally {
    await mf.dispose();
  }
});
