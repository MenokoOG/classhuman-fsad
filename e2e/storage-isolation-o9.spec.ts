import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { box, NOTES_KEY, STORAGE_KEY } from "./progress";

// The other direction: does the other course leave this site's data alone?
// It needs that course's built site, so it runs by hand before a release:
//   OUTPOST9_OUT=/path/to/its/out npm run test:e2e -- storage-isolation-o9
const OTHER = process.env.OUTPOST9_OUT;
const PORT = 4174;
const ORIGIN = `http://127.0.0.1:${PORT}`;

test.use({ serviceWorkers: "allow" });
test.skip(!OTHER, "OUTPOST9_OUT isn't set, so there is no build of the other course to run");

let server: ChildProcess | undefined;
test.beforeAll(async () => {
  if (!OTHER) return;
  const script = fileURLToPath(new URL("./support/serve-shared-origin.mjs", import.meta.url));
  const own = fileURLToPath(new URL("../out", import.meta.url));
  server = spawn(process.execPath, [script, String(PORT), `/classhuman-fsad=${own}`, `/classhuman-outpost9=${OTHER}`], { stdio: ["ignore", "pipe", "inherit"] });
  if (server.stdout) await once(server.stdout, "data");
});
test.afterAll(() => {
  server?.kill();
});

const ownData = (page: Page) =>
  page.evaluate(async (keys) => {
    const cache = await window.caches.open("fsad-precache-v1");
    return {
      items: keys.map((key) => window.localStorage.getItem(key)),
      entries: (await cache.keys()).map((request) => request.url).sort(),
      registered: (await navigator.serviceWorker.getRegistrations()).some((each) => each.scope.endsWith("/classhuman-fsad/")),
    };
  }, [STORAGE_KEY, NOTES_KEY]);

test("the other course's use, reset and worker leave this site's data alone", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(`${ORIGIN}/classhuman-fsad/lessons/m1/`);
  await expect(page.getByText("Ready to use offline.")).toBeVisible({ timeout: 30_000 });
  await box(page, "m1").check();
  await page.getByRole("button", { name: "Trainer notes: off" }).click();
  const before = await ownData(page);
  expect(before.items.every((item) => item !== null)).toBe(true);
  expect(before.entries.length).toBeGreaterThan(400);

  await page.goto(`${ORIGIN}/classhuman-outpost9/modules/pcep/lessons/pcep-1/`);
  await expect(page.getByText("Ready to use offline.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Mark lesson done" }).click();
  await page.goto(`${ORIGIN}/classhuman-outpost9/progress/`);
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.getByRole("button", { name: "Remove my progress" }).click();
  await expect(page.getByText("Progress removed from this browser.")).toBeVisible();
  expect(await ownData(page)).toEqual(before);

  await page.goto(`${ORIGIN}/classhuman-fsad/lessons/m1/`);
  await expect(box(page, "m1")).toBeChecked();
});
