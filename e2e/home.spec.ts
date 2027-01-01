import { expect, test } from "@playwright/test";
import { course, lessons, MISSING } from "./course";

test("the home page shows the hero, the map, 9 stages, 5 rules and the setup notes, all from this origin", async ({ page }) => {
  const origins = new Set<string>();
  const errors: string[] = [];
  page.on("request", (request) => origins.add(new URL(request.url()).origin));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page).toHaveTitle("classHuman AI FSAD");
  await expect(page.getByRole("heading", { level: 1, name: course.home.title })).toBeVisible();
  await expect(page.locator(".map-stop")).toHaveCount(lessons.length);
  await expect(page.locator("ol.stages > li")).toHaveCount(course.stages.length);
  for (const stage of course.stages) await expect(page.locator("ol.stages")).toContainText(stage.label);
  await expect(page.locator("#rules li")).toHaveCount(5);
  await expect(page.locator("#setup h2, #setup h3")).toHaveCount(3);
  await expect(page.getByText(`0 of ${lessons.length} lessons done`)).toBeVisible();
  expect([...origins]).toEqual([new URL(page.url()).origin]);
  expect(errors).toEqual([]);
});

test("the start button opens the first lesson", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: course.home.ctaStart }).click();
  await expect(page.getByRole("heading", { level: 1, name: lessons[0]?.title })).toBeVisible();
});

test("an unknown address gets the not-found page with status 404 and a way home", async ({ page }) => {
  expect((await page.goto(MISSING))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the course home" }).click();
  await expect(page.getByRole("heading", { level: 1, name: course.home.title })).toBeVisible();
});
