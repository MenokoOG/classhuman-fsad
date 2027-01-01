import { expect, test } from "@playwright/test";
import { lessons } from "./course";
import { box, chooseFile, downloadProgress, fillStorage, makeProgress, savedProgress, savedText, STORAGE_KEY } from "./progress";

test("progress survives export, an emptied browser and import, field by field", async ({ page }) => {
  await makeProgress(page);
  const before = await savedProgress(page);
  expect(before).toMatchObject({ formatVersion: 1, completedLessons: ["m1"], doneSteps: ["m1-s1", "m1-s2"], metCriteria: ["m1-c1"] });
  const file = await downloadProgress(page);
  expect(file.name).toMatch(/^fsad-progress-\d{4}-\d{2}-\d{2}\.md$/);
  expect(file.text).toContain("# classHuman AI FSAD progress");

  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
  await expect(page.locator(".progress-summary")).toContainText(`0 of ${lessons.length} lessons done`);
  await chooseFile(page, file.name, file.text);
  await expect(page.getByText(`${file.name} holds 1 lesson done, 2 steps done and 1 criterion met.`)).toBeVisible();
  expect(await savedText(page)).toBeNull();
  await page.getByRole("button", { name: "Replace my progress" }).click();
  await expect(page.getByText("Progress restored from the file.")).toBeVisible();
  expect(await savedProgress(page)).toEqual(before);
});

test("reset asks first, then removes the progress, and no old message stays beside it", async ({ page }) => {
  await makeProgress(page);
  const file = await downloadProgress(page);
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(await savedText(page)).not.toBeNull();
  await page.getByRole("button", { name: "Reset progress" }).click();
  await page.getByRole("button", { name: "Remove my progress" }).click();
  await expect(page.getByText("Progress removed from this browser.")).toBeVisible();
  expect(await savedText(page)).toBeNull();
  await expect(page.getByRole("button", { name: "Reset progress" })).toBeDisabled();
  await chooseFile(page, file.name, file.text);
  await page.getByRole("button", { name: "Replace my progress" }).click();
  await expect(page.getByText("Progress restored from the file.")).toBeVisible();
  await expect(page.getByText("Progress removed from this browser.")).toHaveCount(0);
});

test("a full storage shows a banner, and export still works", async ({ page }) => {
  await fillStorage(page);
  await page.goto("./lessons/m1/");
  await expect(page.locator(".storage-banner")).toBeEmpty();
  await box(page, "m1").check();
  await expect(page.locator(".storage-banner")).toContainText("storage is full, so your progress cannot be saved here.");
  await page.locator(".storage-banner").getByRole("link", { name: "Download a progress file" }).click();
  await expect(page).toHaveURL(/\/progress\/$/);
  await expect(page.locator(".progress-summary")).toContainText(`1 of ${lessons.length} lessons done`);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download progress file" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^fsad-progress-/);
});

test("saved progress that isn't valid is reported, and never trusted", async ({ page }) => {
  await page.addInitScript((key) => window.localStorage.setItem(key, '{"completedLessons":["<img src=x onerror=alert(1)>"]}'), STORAGE_KEY);
  await page.goto("./");
  await expect(page.locator(".storage-banner")).toContainText("could not be read, so the course started fresh");
  await expect(page.getByText(`0 of ${lessons.length} lessons done`)).toBeVisible();
});
