import { expect, test } from "@playwright/test";
import { lessons } from "./course";

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

const files = lessons.flatMap((lesson) => lesson.files.map((file) => ({ lessonId: lesson.id, ...file })));
const cases = [
  ["ends with a newline", files.find((file) => file.code.endsWith("\n"))],
  ["has no final newline", files.find((file) => !file.code.endsWith("\n"))],
  ["holds a no-break space", files.find((file) => file.code.includes("\u00a0"))],
  ["holds a script tag", files.find((file) => file.code.includes("<script"))],
] as const;

for (const [what, file] of cases) {
  test(`copy puts the exact code on the clipboard: a file that ${what}`, async ({ page }) => {
    if (!file) throw new Error(`no file in the course ${what}`);
    await page.goto(`./lessons/${file.lessonId}/`);
    const button = page.locator(`#${file.id}`).getByRole("button");
    await expect(page.locator(`#box-${file.lessonId}`)).toBeEnabled();
    await button.click();
    await expect(button).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(file.code);
    await expect(button).toHaveText("Copy");
  });
}
