import { expect, test } from "@playwright/test";
import { index, lessonOf, lessons, split } from "./course";

for (const [part, group] of split(lessons, 6).entries()) {
  test(`lesson pages hold what the content holds, group ${part + 1}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
    for (const lesson of group) {
      await page.goto(`./lessons/${lesson.id}/`);
      const ids = index.lessons.find((each) => each.id === lesson.id);
      // The boxes come on once the page's scripts run, so this reads the live page.
      await expect(page.locator(`#box-${lesson.id}`), lesson.id).toBeEnabled();
      await expect(page.getByRole("heading", { level: 1 }), lesson.id).toHaveText(lesson.title);
      const found = await page.evaluate(() => ({
        steps: [...document.querySelectorAll("li.step")].map((step) => step.id),
        stepBoxes: [...document.querySelectorAll("li.step > label input")].map((input) => input.id),
        criteria: [...document.querySelectorAll(".criterion-box input")].map((input) => input.id),
        files: [...document.querySelectorAll(".reference-files figure")].map((figure) => ({ id: figure.id, code: figure.querySelector("pre code")?.textContent ?? "" })),
        filesHeading: document.querySelector("#reference-files-title") !== null,
      }));
      expect(found, lesson.id).toEqual({
        steps: ids?.stepIds,
        stepBoxes: ids?.stepIds.map((id) => `box-${id}`),
        criteria: ids?.criterionIds.map((id) => `box-${id}`),
        files: lesson.files.map((file) => ({ id: file.id, code: file.code })),
        filesHeading: lesson.files.length > 0,
      });
    }
    expect(errors).toEqual([]);
  });
}

test("a step keeps the items that come after its check", async ({ page }) => {
  const step = lessonOf("m1").steps.flatMap((block) => (block.kind === "steps" ? block.steps : [])).find((each) => each.items.at(-1)?.kind !== "check");
  if (!step) throw new Error("m1 has no step with an item after its check");
  await page.goto("./lessons/m1/");
  const checkAt = step.items.findIndex((item) => item.kind === "check");
  const kinds = await page.locator(`#${step.id}`).evaluate((element) => [...element.children].map((child) => child.className));
  const shown = kinds.slice(1, 1 + step.items.length);
  expect(shown.indexOf("check-line")).toBe(checkAt);
});

test("the capstone shows its star badge", async ({ page }) => {
  await page.goto("./lessons/capstone/");
  await expect(page.locator(".lesson-badge")).toHaveText("\u2605");
});
