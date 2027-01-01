import { expect, test } from "@playwright/test";
import { course } from "./course";

for (const stage of course.stages) {
  test(`the stage page of ${stage.id} lists its ${stage.lessons.length} lessons in order`, async ({ page }) => {
    await page.goto(`./stages/${stage.id}/`);
    await expect(page.getByRole("heading", { level: 1, name: stage.title })).toBeVisible();
    await expect(page.locator(".lesson-row-title")).toHaveText(stage.lessons.map((lesson) => lesson.title));
    await expect(page.locator(".lesson-rows a.lesson-row-link")).toHaveCount(stage.lessons.length);
    await expect(page.locator("main")).toContainText(`0 of ${stage.lessons.length} done`);
  });
}
