import { expect, test } from "@playwright/test";
import { course } from "./course";

interface Manifest { readonly icons: readonly { readonly src: string; readonly sizes: string; readonly purpose: string }[] }

test("the manifest is scoped to the base path, and the browser decodes each icon at its stated size", async ({ page, request }) => {
  await page.goto("./");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).toBe("/classhuman-fsad/manifest.webmanifest");
  const manifest = (await (await request.get(href ?? "")).json()) as Manifest;
  const base = "/classhuman-fsad/";
  expect(manifest).toMatchObject({ name: "classHuman AI FSAD", short_name: "FSAD", description: course.description, display: "standalone", id: base, start_url: base, scope: base, theme_color: "#0a5cff" });
  expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  for (const icon of manifest.icons) {
    const size = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, icon.src);
    expect(size, icon.src).toBe(icon.sizes);
  }
  for (const link of await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').all()) {
    const response = await request.get((await link.getAttribute("href")) ?? "");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
  }
});
