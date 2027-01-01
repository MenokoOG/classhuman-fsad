import { expect, test } from "@playwright/test";
import { index, lessonOf, lessons } from "./course";
import { box, makeProgress, savedProgress, STORAGE_KEY } from "./progress";

const m1 = index.lessons.find((lesson) => lesson.id === "m1");
const boxes = (m1?.stepIds.length ?? 0) + (m1?.criterionIds.length ?? 0);

test("ticks count on the lesson, the stage and the home page, and a reload keeps them", async ({ page }) => {
  await makeProgress(page);
  await expect(page.locator(".box-count").first()).toHaveText(`3 of ${boxes} boxes ticked`);
  await page.reload();
  for (const id of ["m1", "m1-s1", "m1-s2", "m1-c1"]) await expect(box(page, id)).toBeChecked();
  await expect(box(page, "m1-s3")).not.toBeChecked();
  const stageId = lessonOf("m1").stageId;
  await page.goto(`./stages/${stageId}/`);
  await expect(page.locator("main")).toContainText(`1 of ${lessons.filter((lesson) => lesson.stageId === stageId).length} done`);
  await expect(page.locator("main")).toContainText(`3 of ${boxes} boxes ticked`);
  await page.goto("./");
  await expect(page.getByText(`1 of ${lessons.length} lessons done`)).toBeVisible();
  await page.goto("./lessons/m1/");
  await box(page, "m1").uncheck();
  expect(await savedProgress(page)).toMatchObject({ completedLessons: [], doneSteps: ["m1-s1", "m1-s2"], metCriteria: ["m1-c1"] });
});

test("2 tabs agree: a tick in one shows in the other", async ({ page, context }) => {
  await page.goto("./");
  const other = await context.newPage();
  await other.goto("./lessons/m2/");
  await box(other, "m2").check();
  await expect(page.getByText(`1 of ${lessons.length} lessons done`)).toBeVisible();
});

test("a change to another site's key is ignored", async ({ page, context }) => {
  await makeProgress(page);
  const other = await context.newPage();
  await other.goto("./about/");
  await other.evaluate(() => window.localStorage.setItem("another-site:progress", "x"));
  await expect(box(page, "m1")).toBeChecked();
  await expect(page.locator(".storage-banner")).toBeEmpty();
});

test("saved ids this version doesn't have are kept, and not counted", async ({ page }) => {
  await makeProgress(page);
  const state = (await savedProgress(page)) as { completedLessons: string[] };
  await page.evaluate(([key, text]) => window.localStorage.setItem(key ?? "", text ?? ""), [STORAGE_KEY, JSON.stringify({ ...state, completedLessons: ["m1", "zz9"] })]);
  await page.goto("./progress/");
  await expect(page.locator(".storage-banner")).toContainText("names 1 item this course no longer has");
  await expect(page.locator(".progress-summary")).toContainText(`1 of ${lessons.length} lessons done`);
});
