import { expect, test } from "@playwright/test";

test("trainer notes open every answer and fix, and stay on across lessons and a reload", async ({ page }) => {
  const closed = page.locator("main details:not([open])");
  await page.goto("./lessons/m1/");
  const total = await page.locator("main details").count();
  expect(total).toBeGreaterThan(3);
  await expect(closed).toHaveCount(total);
  await page.getByRole("button", { name: "Trainer notes: off" }).click();
  await expect(closed).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Trainer notes: on" })).toBeVisible();
  await expect(closed).toHaveCount(0);
  await page.locator(".pager-next").click();
  await expect(page).not.toHaveURL(/\/m1\/$/);
  await expect(closed).toHaveCount(0);
  await page.getByRole("button", { name: "Trainer notes: on" }).click();
  await page.reload();
  await expect(page.locator("main details[open]")).toHaveCount(0);
});
