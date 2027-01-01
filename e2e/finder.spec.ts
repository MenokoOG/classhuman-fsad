import { expect, test } from "@playwright/test";
import { course, lessonOf } from "./course";

const { situations } = course.finder;

test("the finder has a chip per situation, and each one lists its own lessons", async ({ page }) => {
  await page.goto("./find/");
  const chips = page.locator(".finder-chip");
  await expect(chips).toHaveText(situations.map((situation) => situation.text));
  await expect(chips.first()).toHaveAttribute("aria-pressed", "true");
  for (const [at, situation] of situations.entries()) {
    await chips.nth(at).click();
    await expect(page.locator('.finder-chip[aria-pressed="true"]')).toHaveText([situation.text]);
    await expect(page.locator(".finder-hit-lesson a")).toHaveText(situation.hits.map((hit) => lessonOf(hit.lessonId).finderLabel ?? ""));
  }
});

test("a hit leads to its lesson", async ({ page }) => {
  await page.goto("./find/");
  await page.locator(".finder-chip").nth(1).click();
  const id = situations[1]?.hits[0]?.lessonId ?? "";
  await page.locator(".finder-hit-lesson a").first().click();
  await expect(page).toHaveURL(new RegExp(`/lessons/${id}/$`));
});

test("with scripts off, every situation is on the page", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("./find/");
  await expect(page.locator(".finder-situation")).toHaveCount(situations.length);
  await context.close();
});
