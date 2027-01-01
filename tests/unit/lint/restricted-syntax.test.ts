import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * The project's own ESLint config, run over short pieces of code. It holds the
 * rules that keep raw HTML and inline styles out of the pages, and that keep
 * this site away from the storage and caches it shares with other sites on
 * the same origin.
 */
const RULE = "no-restricted-syntax";
let eslint: ESLint;

/** The first run loads the config and both parsers, which is slow on a busy machine, so it gets its own time limit. */
const LOAD_LIMIT_MS = 120_000;

beforeAll(async () => {
  eslint = new ESLint({ cwd: process.cwd() });
  await eslint.lintText("export {};\n", { filePath: "scripts/zz-fixture.mjs" });
  await eslint.lintText("export {};\n", { filePath: "src/lib/zz-fixture.ts" });
  await eslint.lintText("export {};\n", { filePath: "src/components/zz-fixture.tsx" });
}, LOAD_LIMIT_MS);

/** How many times the rule fires on `code`, linted as the file `name`. */
async function hits(code: string, name: string): Promise<number> {
  const [result] = await eslint.lintText(code, { filePath: name });
  if (!result) throw new Error(`ESLint gave no result for ${name}`);
  const fatal = result.messages.find((message) => message.fatal);
  if (fatal) throw new Error(`ESLint couldn't read the code: ${fatal.message}`);
  return result.messages.filter((message) => message.ruleId === RULE).length;
}

describe("the shared-origin lint rules", () => {
  it.each([
    "await caches.keys();",
    "await self.caches.keys();",
    "await window.caches.keys();",
    "await globalThis.caches.keys();",
    'await caches.delete("x");',
    'await self.caches.delete("x");',
    'await globalThis.caches.delete("x");',
    "localStorage.clear();",
    "window.localStorage.clear();",
    "globalThis.localStorage.clear();",
  ])("refuses %s", async (code) => {
    expect(await hits(code, "scripts/zz-fixture.mjs")).toBe(1);
  });

  it.each([
    'const cache = await caches.open("fsad-precache-v1"); await cache.keys(); await cache.delete("/a");',
    'const cache = await self.caches.open("fsad-precache-v1"); await cache.keys();',
    'await caches.match("/a");',
    'localStorage.removeItem("classhuman-fsad:progress:v1");',
    'window.localStorage.getItem("classhuman-fsad:progress:v1");',
    "const map = new Map(); map.clear(); map.delete(1); [...map.keys()];",
  ])("allows %s", async (code) => {
    expect(await hits(code, "scripts/zz-fixture.mjs")).toBe(0);
  });

  it("applies in a service worker file and in app code alike", async () => {
    expect(await hits("await self.caches.keys();", "scripts/service-worker-template.js")).toBe(1);
    expect(await hits("export const clear = () => self.caches.delete('x');", "src/lib/zz-fixture.ts")).toBe(1);
  });
});

describe("the page lint rules", () => {
  it("refuses raw HTML and an inline style in JSX", async () => {
    expect(await hits('export const A = () => <p dangerouslySetInnerHTML={{ __html: "x" }} />;', "src/components/zz-fixture.tsx")).toBe(1);
    expect(await hits('export const B = () => <p style={{ color: "red" }}>x</p>;', "src/components/zz-fixture.tsx")).toBe(1);
  });

  it("allows a class name and an SVG geometry attribute", async () => {
    expect(await hits('export const C = () => <svg className="bar"><rect width={40} height={8} /></svg>;', "src/components/zz-fixture.tsx")).toBe(0);
  });
});
