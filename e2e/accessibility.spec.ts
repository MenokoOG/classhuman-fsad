import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { course, MISSING, ROUTES, split } from "./course";
import { box, chooseFile, downloadProgress, fillStorage, importAlert, makeProgress } from "./progress";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const EVERY = [...ROUTES, MISSING];
const NAMED = [
  "./",
  `./stages/${course.stages[0]?.id ?? ""}/`,
  ...new Set([...course.stages.map((stage) => stage.lessons[0]?.id ?? ""), "m1", "w6", "c10", "capstone"].map((id) => `./lessons/${id}/`)),
  ...["exam-maps", "find", "tested", "about", "how-it-works", "progress", "offline"].map((name) => `./${name}/`),
  MISSING,
];

/** Run axe on the page as it is now, and give each violation as 1 readable line. */
async function violations(page: Page, where: string): Promise<string[]> {
  const found = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return found.violations.map((each) => `${where}: ${each.id}: ${each.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(" | ")}`);
}

const SETTINGS = [
  { name: "1280 px light", viewport: DESKTOP, colorScheme: "light", routes: EVERY },
  { name: "390 px dark", viewport: PHONE, colorScheme: "dark", routes: EVERY },
  { name: "1280 px dark", viewport: DESKTOP, colorScheme: "dark", routes: NAMED },
  { name: "390 px light", viewport: PHONE, colorScheme: "light", routes: NAMED },
] as const;

for (const { name, viewport, colorScheme, routes } of SETTINGS) {
  test.describe(name, () => {
    test.use({ viewport, colorScheme });

    for (const [part, group] of split(routes, Math.ceil(routes.length / 7)).entries()) {
      test(`no WCAG 2.2 AA violation, pages group ${part + 1}`, async ({ page }) => {
        test.setTimeout(120_000);
        const found: string[] = [];
        for (const route of group) {
          await page.goto(route);
          await expect(page.locator(".offline-status")).not.toBeEmpty();
          found.push(...(await violations(page, route)));
        }
        expect(found).toEqual([]);
      });
    }

    test("no violation in the states a reader can reach", async ({ page }) => {
      test.setTimeout(90_000);
      const found: string[] = [];
      await makeProgress(page);
      await page.locator("main details.reveal summary").first().click();
      await page.locator("main details.fix summary").first().click();
      found.push(...(await violations(page, "ticked boxes, an open answer and an open fix")));
      await page.goto("./");
      found.push(...(await violations(page, "home with progress")));
      await page.goto("./find/");
      await page.locator(".finder-chip").nth(1).click();
      found.push(...(await violations(page, "second finder chip")));
      const file = await downloadProgress(page);
      await chooseFile(page, "good.md", file.text);
      await expect(page.getByRole("button", { name: "Replace my progress" })).toBeVisible();
      found.push(...(await violations(page, "import question")));
      await chooseFile(page, "bad.md", "not a progress file");
      await expect(importAlert(page)).toBeVisible();
      await page.getByRole("button", { name: "Reset progress" }).click();
      found.push(...(await violations(page, "import error and reset question")));
      await fillStorage(page);
      await page.goto("./lessons/m2/");
      await box(page, "m2").check();
      await expect(page.locator(".storage-banner")).toContainText("storage is full");
      found.push(...(await violations(page, "storage banner")));
      expect(found).toEqual([]);
    });
  });
}

test.describe("by keyboard alone", () => {
  const ring = (page: Page) =>
    page.locator(":focus").evaluate((element) => {
      const style = getComputedStyle(element);
      return style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2;
    });

  test("the skip link is first, and every stop on the home page shows where focus is", async ({ page }) => {
    await page.goto("./");
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toHaveAttribute("href", /#main$/);
    for (let stop = 0; stop < 30; stop += 1) {
      await page.keyboard.press("Tab");
      expect(await ring(page), await page.locator(":focus").evaluate((element) => element.outerHTML.slice(0, 120))).toBe(true);
    }
  });

  test("a step box, a copy button, a finder chip, export and reset all work from the keyboard", async ({ page }) => {
    await page.goto("./lessons/m1/");
    await expect(box(page, "m1-s1")).toBeEnabled();
    await box(page, "m1-s1").focus();
    await page.keyboard.press("Space");
    await expect(box(page, "m1-s1")).toBeChecked();
    const copy = page.getByRole("button", { name: /^Copy: / }).first();
    await copy.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /^(Copied|Select it): / }).first()).toBeVisible();
    await page.goto("./find/");
    await page.locator(".finder-chip").first().focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.locator(".finder-chip").nth(1)).toHaveAttribute("aria-pressed", "true");
    await page.goto("./progress/");
    await page.getByRole("button", { name: "Download progress file" }).focus();
    await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
    await page.getByRole("button", { name: "Reset progress" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".confirm")).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Progress removed from this browser.")).toBeFocused();
  });
});
