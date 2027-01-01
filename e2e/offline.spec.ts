import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { lessons, MISSING, ROUTES } from "./course";
import { box, makeProgress, savedText } from "./progress";

test.use({ serviceWorkers: "allow" });
// 1 test rewrites out/sw.js for a moment, so the tests in this file run one at a time.
test.describe.configure({ mode: "serial" });

const READY = "Ready to use offline.";
const SW_FILE = fileURLToPath(new URL("../out/sw.js", import.meta.url));

test("after 1 online visit all 82 pages open with the network off", async ({ page, context, baseURL }) => {
  test.setTimeout(90_000);
  const failed: string[] = [];
  await page.goto("./");
  await expect(page.getByText(READY)).toBeVisible({ timeout: 30_000 });
  await context.setOffline(true);
  page.on("requestfailed", (request) => {
    // A page that is left while it still fetches ahead ends those requests itself.
    if (request.failure()?.errorText !== "net::ERR_ABORTED") failed.push(request.url());
  });
  expect(ROUTES).toHaveLength(82);
  for (const route of ROUTES) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
    expect(response?.fromServiceWorker(), route).toBe(true);
    await expect(page.locator("h1"), route).toHaveCount(1);
  }
  // Every file the worker saved is one it also serves, the names with a "$" in them included.
  const saved = [...(await readFile(SW_FILE, "utf8")).matchAll(/"(\/classhuman-fsad\/[^"]*)"/g)].map((found) => found[1] ?? "");
  const paths = [...new Set(saved)].filter((path) => path.includes("$"));
  expect(paths.length).toBe(lessons.length + 9);
  const unserved = await page.evaluate(async (all) => {
    const bad: string[] = [];
    for (const path of all) if (!(await fetch(path).then((response) => response.ok, () => false))) bad.push(path);
    return bad;
  }, paths);
  expect(unserved).toEqual([]);
  expect(failed.filter((url) => url.startsWith(baseURL ?? ""))).toEqual([]);
});

test("offline, progress saves, links work, and a page that isn't in the course says so", async ({ page, context }) => {
  await page.goto("./");
  await expect(page.getByText(READY)).toBeVisible({ timeout: 30_000 });
  await context.setOffline(true);
  await makeProgress(page);
  await expect(page.getByText(`You are offline. ${READY}`)).toBeVisible();
  await page.reload();
  await expect(box(page, "m1-s1")).toBeChecked();
  await page.locator(".pager-next").click();
  await expect(page).not.toHaveURL(/\/m1\/$/);
  await expect(page.locator("li.step").first()).toBeVisible();
  await page.goto("./lessons/m2");
  await expect(page).toHaveURL(/\/lessons\/m2\/$/);
  expect((await page.goto(MISSING))?.status()).toBe(503);
  await expect(page.getByRole("heading", { level: 1, name: "You are offline" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the course home" }).click();
  await expect(page.getByText(`1 of ${lessons.length} lessons done`)).toBeVisible();
});

test("a new version waits for the reader, takes over on reload, and leaves another site's data alone", async ({ page }) => {
  test.setTimeout(60_000);
  await makeProgress(page);
  await expect(page.getByText(READY)).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    window.localStorage.setItem("another-site:progress", "theirs");
    await (await window.caches.open("another-site-cache")).put("/theirs", new Response("theirs"));
  });
  const before = await savedText(page);
  const original = await readFile(SW_FILE, "utf8");
  try {
    // Stand in for a new deploy: the worker file changes by a few bytes.
    await writeFile(SW_FILE, `${original}\n// a newer build\n`);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await expect(page.getByText("A new version of the course is ready.")).toBeVisible({ timeout: 30_000 });
    await expect(box(page, "m1")).toBeChecked();
    await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Reload to update" }).click()]);
    await expect(page.getByText(READY)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("A new version of the course is ready.")).toHaveCount(0);
    expect(await page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting))).toBe(false);
  } finally {
    await writeFile(SW_FILE, original);
  }
  expect(await savedText(page)).toBe(before);
  const theirs = await page.evaluate(async () => [window.localStorage.getItem("another-site:progress"), await (await (await window.caches.open("another-site-cache")).match("/theirs"))?.text()]);
  expect(theirs).toEqual(["theirs", "theirs"]);
});
