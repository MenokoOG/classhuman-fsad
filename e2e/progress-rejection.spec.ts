import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { chooseFile, downloadProgress, importAlert, makeProgress, savedText } from "./progress";

test("a bad file of each of the 10 kinds is refused with its own message, and changes nothing", async ({ page }) => {
  await makeProgress(page);
  const before = await savedText(page);
  const { text } = await downloadProgress(page);
  const swap = (from: string | RegExp, to: string): string => {
    const edited = text.replace(from, to);
    expect(edited, String(from)).not.toBe(text);
    return edited;
  };
  const cases: readonly (readonly [string, string | Buffer, RegExp])[] = [
    ["TOO_LARGE", Buffer.alloc(1_048_577, "a"), /larger than 1 MB/],
    ["NOT_TEXT", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0xd8]), /This file is not text/],
    ["NO_HEADER", "not a progress file", /does not start with a progress header/],
    ["BAD_HEADER", swap(/^exportedAt: .*$/m, "exportedAt: yesterday"), /The header of this file is damaged/],
    ["WRONG_FORMAT", swap("format: fsad-progress", "format: <img src=x onerror=alert(1)>"), /says its format is "<img src=x onerror=alert\(1\)>"/],
    ["UNSUPPORTED_VERSION", swap("formatVersion: 1", "formatVersion: 2"), /uses progress format version 2/],
    ["WRONG_COURSE", swap(/^courseId: .*$/m, "courseId: another-course"), /is for the course "another-course"/],
    ["BAD_SECTION", swap("## Steps done", "## Steps"), /section of this file is missing|not in the progress format/],
    ["CHECKSUM_MISMATCH", swap("- m1-s2", "- m1-s3"), /changed or damaged after it was downloaded/],
  ];
  for (const [code, content, message] of cases) {
    await chooseFile(page, `${code}.md`, content);
    await expect(importAlert(page), code).toContainText(`${code}.md was not used.`);
    await expect(importAlert(page), code).toContainText(message);
    await expect(importAlert(page), code).toContainText("Your progress in this browser is unchanged.");
    await expect(importAlert(page).locator("img")).toHaveCount(0);
    expect(await savedText(page), code).toBe(before);
  }

  // The 10th kind needs a right checksum for a state that names an unknown lesson.
  const state = JSON.parse(before ?? "{}") as Record<string, unknown>;
  const canonical = JSON.stringify({ ...state, completedLessons: ["m1", "zz9"] }, Object.keys(state).sort());
  const own = createHash("sha256").update(JSON.stringify(state, Object.keys(state).sort())).digest("hex");
  expect(text, "the checksum is over the state as JSON with sorted keys").toContain(`checksum: sha256:${own}`);
  const unknown = swap("- m1\n", "- m1\n- zz9\n").replace(own, createHash("sha256").update(canonical).digest("hex"));
  await chooseFile(page, "UNKNOWN_ITEMS.md", unknown);
  await expect(importAlert(page)).toContainText("This file names 1 item this course does not have.");
  await expect(importAlert(page).getByRole("listitem")).toHaveText(["zz9"]);
  expect(await savedText(page)).toBe(before);

  await chooseFile(page, "good.md", text);
  await expect(page.getByRole("heading", { name: "Replace the progress in this browser?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  expect(await savedText(page)).toBe(before);
});

test("the import question can be answered with the keyboard alone", async ({ page }) => {
  await makeProgress(page);
  const { text } = await downloadProgress(page);
  await chooseFile(page, "good.md", text);
  await expect(page.locator(".import-panel")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Replace my progress" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Progress restored from the file.")).toBeVisible();
});
