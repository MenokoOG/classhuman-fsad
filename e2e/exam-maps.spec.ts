import { expect, test } from "@playwright/test";
import { course } from "./course";

test("the exam maps page has its 3 anchors, its group rows and links to lessons", async ({ page }) => {
  const { blocks } = course.pages["exam-maps"];
  const anchors = blocks.flatMap((block) => (block.kind === "heading" && block.anchor !== null ? [block.anchor] : []));
  const groups = blocks.flatMap((block) => (block.kind === "table" ? block.rows.filter((row) => row.kind === "group") : []));
  expect(anchors).toHaveLength(3);
  await page.goto("./exam-maps/");
  for (const anchor of anchors) {
    await expect(page.locator(`#${anchor}`)).toBeVisible();
    await page.goto(`./exam-maps/#${anchor}`);
    await expect(page.locator(`#${anchor}`)).toBeInViewport();
  }
  await expect(page.locator("tr.group")).toHaveCount(groups.length);
  const first = page.locator('main td a[href*="/lessons/"]').first();
  const href = await first.getAttribute("href");
  await first.click();
  await expect(page).toHaveURL(new RegExp(`${href ?? "none"}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
