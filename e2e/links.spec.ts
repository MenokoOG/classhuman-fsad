import { expect, test } from "@playwright/test";
import { BASE_PATH } from "../src/lib/site-config";
import { ROUTES } from "./course";

test("every link inside the site leads to a page that is there, and every # target exists", async ({ request, baseURL }) => {
  test.setTimeout(60_000);
  const unescape = (text: string): string => text.replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
  const pages = new Map<string, string>();
  const read = async (path: string): Promise<string> => {
    const known = pages.get(path);
    if (known !== undefined) return known;
    const response = await request.get(path);
    const html = response.status() === 200 ? await response.text() : "";
    pages.set(path, html);
    return html;
  };
  const start = ROUTES.map((route) => new URL(route, baseURL).pathname);
  const problems: string[] = [];
  let checked = 0;
  for (const from of start) {
    const html = await read(from);
    for (const [, raw = ""] of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) {
      const url = new URL(unescape(raw), new URL(from, baseURL));
      if (url.origin !== new URL(baseURL ?? "").origin) continue;
      checked += 1;
      if (!url.pathname.startsWith(`${BASE_PATH}/`)) problems.push(`${from} links outside the base path: ${raw}`);
      const target = await read(url.pathname);
      if (target === "") problems.push(`${from} links to a page that isn't there: ${raw}`);
      else if (url.hash !== "" && !target.includes(` id="${url.hash.slice(1)}"`)) problems.push(`${from} links to an anchor that isn't there: ${raw}`);
    }
  }
  expect([...new Set(problems)]).toEqual([]);
  expect(checked).toBeGreaterThan(5000);
});

test("a deep link to a reference file lands below the sticky strip", async ({ page }) => {
  await page.goto("./lessons/w0/#f-w0-1");
  const top = () => page.locator("#f-w0-1").evaluate((element) => element.getBoundingClientRect().top);
  const strip = await page.locator(".lesson-nav").evaluate((element) => element.getBoundingClientRect().height);
  await expect.poll(top).toBeGreaterThanOrEqual(strip - 1);
  expect(await top()).toBeLessThan(400);
});

test("links to other sites carry rel and open in the same tab", async ({ page }) => {
  await page.goto("./exam-maps/");
  const links = await page.locator('main a[href^="https://"]').evaluateAll((all) => all.map((link) => [link.getAttribute("rel"), link.getAttribute("target")]));
  expect(links.length).toBeGreaterThan(0);
  expect(links.every(([rel, target]) => rel === "noopener noreferrer" && target === null)).toBe(true);
});
