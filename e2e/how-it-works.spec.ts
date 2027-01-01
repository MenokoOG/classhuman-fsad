import { expect, test } from "@playwright/test";
import { course, lessons } from "./course";
import { chooseFile, savedProgress } from "./progress";

test("the example file on the page is one the site takes, and the counts are the course's", async ({ page }) => {
  await page.goto("./how-it-works/");
  const main = page.locator("main");
  await expect(main).toContainText(`${lessons.length} lessons`);
  await expect(main).toContainText(String(course.expected.steps));
  const example = (await page.locator("pre code").filter({ hasText: "format: fsad-progress" }).textContent()) ?? "";
  await page.goto("./progress/");
  await chooseFile(page, "example.md", example);
  await page.getByRole("button", { name: "Replace my progress" }).click();
  await expect(page.getByText("Progress restored from the file.")).toBeVisible();
  expect(await savedProgress(page)).toMatchObject({ completedLessons: [lessons[0]?.id] });
});

test("the page says why the course has so much code", async ({ page }) => {
  await page.goto("./how-it-works/");
  await expect(page.getByRole("heading", { level: 3, name: "Why so much code?" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("We believe in awesome, trustworthy, safe and secure code.");
});
