import { expect, test } from "@playwright/test";
import { course, lessonOf, lessons } from "./course";
import { box } from "./progress";

test("the map has a real link per lesson, and Tab and Enter reach one", async ({ page }) => {
  await page.goto("./");
  const map = page.getByRole("navigation", { name: course.home.mapLabel });
  await expect(map.getByRole("link")).toHaveCount(lessons.length);
  await map.getByRole("link").first().focus();
  await page.keyboard.press("Tab");
  await expect(map.getByRole("link").nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: lessons[1]?.title })).toBeVisible();
});

test("a ticked lesson shows as done on the map and in the strip", async ({ page }) => {
  await page.goto("./lessons/m1/");
  await box(page, "m1").check();
  await expect(page.locator(".lesson-nav .done-mark")).toHaveCount(1);
  await page.goto("./");
  const { badge, short } = lessonOf("m1");
  await expect(page.locator(".flight-map").getByRole("link", { name: `Lesson ${badge}, ${short}, done` })).toBeVisible();
  await expect(page.locator(".flight-map .done-mark")).toHaveCount(1);
});
