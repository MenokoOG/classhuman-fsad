import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Preloads {
  readonly FIRST_FONTS: readonly string[];
  preloadLinks(names: readonly string[]): string;
  addLinks(html: string, links: string): string;
  main(root: string, log: (line: string) => void): Promise<number>;
}

// Loaded by URL because the project does not type-check JavaScript files.
const fonts = (await import(/* @vite-ignore */ new URL("../../../scripts/add-font-preloads.mjs", import.meta.url).href)) as Preloads;

const NAMES = ["chakra-petch-latin-600-normal.a1.woff2", "chakra-petch-latin-700-normal.b2.woff2", "figtree-latin-400-normal.c3.woff", "figtree-latin-400-normal.c3.woff2", "figtree-latin-600-normal.d4.woff2"];
const PAGE = '<!DOCTYPE html><html lang="en"><head><meta charSet="utf-8"/><script src="/a.js"></script></head><body></body></html>';

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("preloadLinks", () => {
  it("names the woff2 file of each first font, under the base path", () => {
    const links = fonts.preloadLinks(NAMES);
    expect([...links.matchAll(/href="([^"]+)"/g)].map((found) => found[1])).toEqual(["figtree-latin-400-normal.c3", "figtree-latin-600-normal.d4", "chakra-petch-latin-700-normal.b2"].map((name) => `/classhuman-fsad/_next/static/media/${name}.woff2`));
    expect(links.match(/crossorigin=""/g)).toHaveLength(3);
  });

  it("stops the build when a font is missing or there are 2 of it", () => {
    expect(() => fonts.preloadLinks(NAMES.slice(0, 2))).toThrow(/expected 1 woff2 file for figtree-latin-400-normal, found 0/);
    expect(() => fonts.preloadLinks([...NAMES, "figtree-latin-600-normal.e5.woff2"])).toThrow(/found 2/);
  });
});

describe("addLinks", () => {
  it("puts the links ahead of every script, once", () => {
    const links = fonts.preloadLinks(NAMES);
    const html = fonts.addLinks(PAGE, links);
    expect(html).toBe(PAGE.replace('<meta charSet="utf-8"/>', `<meta charSet="utf-8"/>${links}`));
    expect(fonts.addLinks(html, links)).toBe(html);
  });

  it("stops on a page with no charset line", () => {
    expect(() => fonts.addLinks("<html></html>", "x")).toThrow(/no charset line/);
  });
});

describe("main", () => {
  it("writes the links into every page of the build, in every folder", async () => {
    root = mkdtempSync(join(tmpdir(), "font-preloads-"));
    mkdirSync(join(root, "_next/static/media"), { recursive: true });
    mkdirSync(join(root, "lessons/m1"), { recursive: true });
    for (const name of NAMES) writeFileSync(join(root, "_next/static/media", name), "");
    for (const page of ["index.html", "lessons/m1/index.html"]) writeFileSync(join(root, page), PAGE);
    const log: string[] = [];
    expect(await fonts.main(root, (line) => log.push(line))).toBe(2);
    expect(readFileSync(join(root, "lessons/m1/index.html"), "utf8")).toContain("figtree-latin-400-normal.c3.woff2");
    expect(log).toEqual(["add-font-preloads: named 3 fonts in 2 pages"]);
  });
});
