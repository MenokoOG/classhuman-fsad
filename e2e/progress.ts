import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { PROGRESS_STORAGE_KEY } from "../src/progress/progress-types";

export const STORAGE_KEY = PROGRESS_STORAGE_KEY;
export const NOTES_KEY = "classhuman-fsad:trainer-notes:v1";

/** The progress the browser has saved, as text, or null when the key is absent. */
export const savedText = (page: Page): Promise<string | null> => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);

/** The same, parsed. */
export const savedProgress = async (page: Page): Promise<unknown> => JSON.parse((await savedText(page)) ?? "null") as unknown;

/** The box of a lesson, a step or a criterion. */
export const box = (page: Page, id: string) => page.locator(`#box-${id}`);

/** Tick lesson m1, its first 2 steps and its first criterion. */
export async function makeProgress(page: Page): Promise<void> {
  await page.goto("./lessons/m1/");
  for (const id of ["m1", "m1-s1", "m1-s2", "m1-c1"]) await box(page, id).check();
}

/** Click "Download progress file" on the Progress page and return the file. */
export async function downloadProgress(page: Page): Promise<{ name: string; text: string }> {
  await page.goto("./progress/");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download progress file" }).click()]);
  return { name: download.suggestedFilename(), text: await readFile(await download.path(), "utf8") };
}

export const chooseFile = (page: Page, name: string, content: string | Buffer): Promise<void> =>
  page.getByLabel("Choose a progress file").setInputFiles({ name, mimeType: "text/markdown", buffer: Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8") });

export const importAlert = (page: Page) => page.locator(".import-panel").getByRole("alert");

/** Make every save in this page fail the way a full storage does. */
export const fillStorage = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
