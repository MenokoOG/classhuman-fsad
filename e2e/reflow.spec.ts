import { expect, test } from "@playwright/test";
import { MISSING, ROUTES, split } from "./course";

for (const width of [390, 320]) {
  for (const [part, routes] of split([...ROUTES, MISSING], 3).entries()) {
    test(`nothing scrolls sideways at ${width} px, group ${part + 1}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 844 });
      const wide: string[] = [];
      for (const route of routes) {
        await page.goto(route);
        const found = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (found > 0) wide.push(`${route} is ${found} px too wide`);
      }
      expect(wide).toEqual([]);
    });
  }
}

test("tables stack at 390 px, and a cell shows its column's name", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./lessons/l1/");
  const cell = page.locator("td[data-label]").first();
  expect(await cell.evaluate((element) => getComputedStyle(element).display)).not.toBe("table-cell");
  expect(await cell.evaluate((element) => getComputedStyle(element, "::before").content)).toContain(await cell.getAttribute("data-label"));
});

for (const width of [390, 1280]) {
  for (const id of ["m1", "w6"]) {
    test(`the layout of ${id} holds still while it loads at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() => {
        const seen = window as unknown as { __shift: number };
        seen.__shift = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) seen.__shift += (entry as PerformanceEntry & { value: number }).value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(`./lessons/${id}/`, { waitUntil: "networkidle" });
      await expect(page.locator(`#box-${id}`)).toBeEnabled();
      expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift)).toBeLessThan(0.1);
    });
  }
}

test("nothing moves for a reader who asked for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const moving = await page.evaluate(() => [...document.querySelectorAll("*")].filter((element) => {
    const style = getComputedStyle(element);
    const long = (value: string): boolean => value.split(",").some((each) => parseFloat(each) > 0.01);
    return long(style.transitionDuration) || (style.animationName !== "none" && long(style.animationDuration));
  }).length);
  expect(moving).toBe(0);
});
