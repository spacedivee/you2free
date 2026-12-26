import { expect, type Page, test } from "@playwright/test";
import { emptyAcademic, type Term } from "../../shared/academic";
import { add, date, today } from "../../shared/calendar";
import { menu, setup } from "../support/guest";

const headers = { Origin: "http://127.0.0.1:8893", "X-YouFree-Preview": "local" };
const id = () => crypto.randomUUID();
const zone = "America/Toronto";
async function open(page: Page) {
  await page.goto("/");
  await setup(page);
  await menu(page, "Find Time");
  await page.getByRole("button", { name: "Plan manually" }).waitFor();
}
test("75/J02/001 classmate discovery through consent withdrawal", async ({ page }) => {
  test.setTimeout(75000);
  await open(page);
  const nav = (name: string) => menu(page, name);
  const tab = (name: string) =>
    page.locator(".social aside button").filter({ hasText: name }).click();
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const role = async (value: string) => {
    const actor = page.getByLabel("Viewing as");
    await actor.selectOption(value);
    await expect(actor).toHaveValue(value);
  };
  await nav("Friends");
  await tab("Classmates");
  await btn("Enable demo discovery").click();
  const jules = page.getByRole("article").filter({ hasText: "Jules" });
  await jules.getByText("Add friend").click();
  await expect(jules).toHaveCount(0);
  await tab("Requests");
  await btn("Cancel request").waitFor();
  await role("p5");
  await btn("Accept").click();
  await page.getByText("No incoming requests.").waitFor();
  await tab("Friends");
  page.once("dialog", (d) => d.accept());
  await btn("Share demo availability").click();
  await btn("Stop demo sharing").waitFor();
  await role("p1");
  await nav("Find Time");
  await page.getByLabel("Jules Petit").check();
  await page.getByLabel("First day").fill("2032-01-05");
  await page.getByLabel("Last day").fill("2032-01-11");
  const request = page.waitForRequest((r) => r.url().endsWith("/availability/compare"));
  await btn("Check availability").click();
  const previous = (await request).postDataJSON();
  await btn("Preview time 1").waitFor();
  await nav("Friends");
  await role("p5");
  await btn("Stop demo sharing").click();
  await btn("Share demo availability").waitFor();
  await role("p1");
  await nav("Find Time");
  await page.getByLabel("Maya Roy").waitFor();
  await expect(page.getByLabel("Jules Petit")).toHaveCount(0);
  const revision = (await (await page.request.get("/api/v1/preview/me/social")).json()).revision;
  for (const data of [previous, { ...previous, revision }]) {
    const res = await page.request.post("/api/v1/preview/availability/compare", { headers, data });
    expect(await res.json()).toMatchObject({ complete: false, slots: [], ids: [], windows: [] });
  }
});

test("75/J06/001 retiring a term preserves personal time, friends and invitation state", async ({
  page,
}) => {
  test.setTimeout(60000);
  await open(page);
  const base = "/api/v1/preview/me/";
  const now = today(zone),
    start = add(now, -28),
    end = add(now, -10);
  const term: Term = {
    id: id(),
    campus: "qc104-1",
    season: "Winter",
    start,
    end,
    confirmed: false,
    successor: null,
    adjustments: {},
    courses: [
      {
        id: id(),
        title: "Geometry",
        code: "",
        section: "",
        meetings: [
          {
            id: id(),
            kind: "Lecture",
            weekday: date(start).dayOfWeek,
            from: "10:00",
            to: "11:00",
            location: "Campus",
            room: "A",
            start,
            end,
            interval: 1,
            changes: {},
          },
        ],
      },
    ],
  };
  const next: Term = {
    ...term,
    id: id(),
    season: "Fall",
    start: add(now, -2),
    end: add(now, 60),
    courses: [],
  };
  let draft = emptyAcademic();
  const save = async (terms: Term[]) => {
    const res = await page.request.put(base + "academic", {
      headers,
      data: { operation: id(), draft: { ...draft, terms } },
    });
    expect(res.ok()).toBe(true);
    draft = await res.json();
  };
  await save([term]);
  term.confirmed = true;
  await save([term]);
  await save([term, next]);
  next.confirmed = true;
  await save([term, next]);
  const personal = await page.request.post(base + "calendar", {
    headers,
    data: {
      id: id(),
      version: 0,
      key: null,
      action: "save",
      value: {
        title: "Appointment",
        start,
        end: start,
        from: "12:00",
        to: "13:00",
        zone,
        startFold: "ask",
        endFold: "ask",
        category: "personal.other",
        location: "",
        notes: "",
        status: "Busy",
        rule: null,
      },
    },
  });
  expect(personal.ok()).toBe(true);
  const time = Math.ceil(Date.now() / 60000) * 60000 + 86400000;
  const invite = await page.request.post(base + "social", {
    headers,
    data: {
      operation: id(),
      revision: 0,
      command: {
        action: "event",
        event: {
          kind: "publish",
          guests: ["p2"],
          details: {
            title: "Study",
            place: "",
            description: "",
            start: time,
            end: time + 3600000,
            zone,
          },
        },
      },
    },
  });
  expect(invite.ok()).toBe(true);
  const initial = await invite.json();
  const calendar = async () =>
    (
      await (
        await page.request.get(base + "calendar", { params: { start, end: add(start, 1), zone } })
      ).json()
    ).slots;
  expect(await calendar()).toMatchObject([
    { item: { title: "Geometry" } },
    { item: { title: "Appointment" } },
  ]);
  await save([{ ...term, successor: next.id }, next]);
  expect(await calendar()).toMatchObject([{ item: { title: "Appointment" } }]);
  expect(await (await page.request.get(base + "social")).json()).toMatchObject({
    friends: initial.friends,
    events: initial.events,
  });
  expect(draft.terms[0].courses).toHaveLength(1);
});

test("75/perf/001 bounded local calendar, comparison, event and message timings", async ({
  page,
}) => {
  test.setTimeout(90000);
  await open(page);
  const base = "/api/v1/preview/";
  const range = { start: "2032-01-05", end: "2032-02-05", zone };
  const results: Record<string, number[]> = {};
  for (let i = 0; i < 10; i++) {
    const start = Date.UTC(2032, 0, 5 + i, 17);
    const measure = async (key: string, path: string, data?: object) => {
      const at = performance.now();
      const res = data
        ? await page.request.post(base + path, { headers, data })
        : await page.request.get(base + path, { params: range });
      const elapsed = performance.now() - at;
      expect(res.ok()).toBe(true);
      const json = await res.json();
      results[key] ??= [];
      results[key].push(elapsed);
      return json;
    };
    const saved = await measure("event", "me/social", {
      operation: id(),
      revision: i,
      command: {
        action: "event",
        event: {
          kind: "publish",
          guests: ["p2"],
          details: {
            title: "Sample",
            place: "",
            description: "",
            start,
            end: start + 3600000,
            zone,
          },
        },
      },
    });
    expect(saved.events).toHaveLength(i + 1);
    expect((await measure("calendar", "me/calendar")).slots).toHaveLength(i + 1);
    expect(
      (
        await measure("compare", "availability/compare", {
          schemaVersion: 1,
          revision: i + 1,
          range,
          selection: { participantIds: ["p2"] },
          duration: 60,
          mode: "strict",
          hours: null,
          weekdays: [1, 2, 3, 4, 5, 6, 7],
        })
      ).complete,
    ).toBe(true);
    await measure("message", "messages", {
      kind: "send",
      revision: i + 1,
      peer: "p2",
      edge: "a",
      id: id(),
      body: "Synthetic",
    });
  }
  const summary = Object.fromEntries(
    Object.entries(results).map(([key, v]) => {
      v.sort((a, b) => a - b);
      return [
        key,
        { samples: v.length, p50: Math.ceil(v[4]), p95: Math.ceil(v[9]), p99: Math.ceil(v[9]) },
      ];
    }),
  );
  console.log("LOCAL_MS " + JSON.stringify(summary));
});
