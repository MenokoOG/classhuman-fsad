import { expect, test } from "@playwright/test";
import { chooseFile, downloadProgress, makeProgress, NOTES_KEY, savedText, STORAGE_KEY } from "./progress";

test.use({ serviceWorkers: "allow" });

const O9_PROGRESS = JSON.stringify({ formatVersion: 1, courseId: "outpost9-python", courseVersion: "1.0.0", completedLessons: ["pcep-1"], quizResults: [] });
/** What other sites on this origin may have stored before this one is opened. */
const SEED: Readonly<Record<string, string>> = {
  "classhuman-outpost9:progress:v1": O9_PROGRESS,
  "classhuman-outpost9:trainer-notes:v1": "on",
  "classhuman-fsad-progress-v1": '{"old":true}',
  unrelated: "left here by someone else",
};
const SEED_CACHES = ["outpost9-precache-v1", "other-cache"];

test("this site leaves every other site's storage, caches and pages alone", async ({ page, baseURL }) => {
  test.setTimeout(60_000);
  const { origin } = new URL(baseURL ?? "");
  const seedPage = `${origin}/__seed__.html`;
  await page.route(seedPage, (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>seed</title>" }));
  await page.goto(seedPage);
  await page.evaluate(async ([items, names]) => {
    for (const [key, value] of Object.entries(items)) window.localStorage.setItem(key, value);
    for (const name of names) await (await window.caches.open(name)).put("/theirs", new Response(name));
  }, [SEED, SEED_CACHES] as const);

  await makeProgress(page);
  await expect(page.getByText("Ready to use offline.")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Trainer notes: off" }).click();
  const file = await downloadProgress(page);
  await chooseFile(page, file.name, file.text);
  await page.getByRole("button", { name: "Replace my progress" }).click();
  const own = await page.evaluate(() => Object.keys(window.localStorage));
  expect(own.filter((key) => !(key in SEED)).sort()).toEqual([STORAGE_KEY, NOTES_KEY].sort());
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.getByRole("button", { name: "Remove my progress" }).click();
  expect(await savedText(page)).toBeNull();

  const after = await page.evaluate(async (names) => {
    // eslint-disable-next-line no-restricted-syntax -- the test lists the caches to prove the site added only its own
    const caches = await window.caches.keys();
    const bodies = await Promise.all(names.map(async (name) => (await (await window.caches.open(name)).match("/theirs"))?.text()));
    const registrations = (await navigator.serviceWorker.getRegistrations()).map((each) => new URL(each.scope).pathname);
    return { items: { ...window.localStorage } as Record<string, string>, caches, bodies, registrations, session: window.sessionStorage.length };
  }, SEED_CACHES);
  for (const [key, value] of Object.entries(SEED)) expect(after.items[key], key).toBe(value);
  expect(after.caches.sort()).toEqual([...SEED_CACHES, "fsad-precache-v1"].sort());
  expect(after.bodies).toEqual(SEED_CACHES);
  expect(after.registrations).toEqual(["/classhuman-fsad/"]);
  expect(after.session).toBe(0);
  expect((await page.goto(`${origin}/classhuman-outpost9/`))?.fromServiceWorker()).toBe(false);
});

test("another course's value under this site's key is reported and not used", async ({ page }) => {
  await page.addInitScript(([key, value]) => window.localStorage.setItem(key ?? "", value ?? ""), [STORAGE_KEY, O9_PROGRESS]);
  await page.goto("./progress/");
  await expect(page.locator(".storage-banner")).toContainText("could not be read");
  await expect(page.locator(".progress-summary")).toContainText("0 of");
});
