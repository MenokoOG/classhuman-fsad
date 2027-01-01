import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE_PATH } from "@/lib/site-config";

interface Limit { readonly id: string; readonly label: string; readonly limit: number }
interface Row extends Limit { readonly bytes: number; readonly where: string | null; readonly over: boolean }
interface Options { readonly root?: string; readonly budget?: readonly Limit[]; readonly log?: (line: string) => void; readonly logError?: (line: string) => void }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface SizeReport {
  readonly BUDGET: readonly Limit[];
  readonly USAGE: string;
  measure(root: string): Promise<Record<string, { bytes: number; where: string | null }>>;
  report(root: string, budget?: readonly Limit[]): Promise<Row[]>;
  formatRow(row: Row): string;
  main(args: readonly string[], options?: Options): Promise<number>;
}

// Loaded by URL because the project does not type-check JavaScript files.
const scriptUrl = new URL("../../../scripts/size-report.mjs", import.meta.url).href;
const sizes = (await import(/* @vite-ignore */ scriptUrl)) as SizeReport;

const gz = (content: string | Buffer): number => gzipSync(content).byteLength;
const chunk = (name: string): string => `${BASE_PATH}/_next/static/chunks/${name}`;
/** A page that loads these chunks: one by a script tag, the rest named in its inline data, as the real pages do. */
const page = (body: string, chunks: readonly string[]): string =>
  `<html><head>${chunks.slice(0, 1).map((name) => `<script src="${chunk(name)}" async=""></script>`).join("")}</head><body>${body}` +
  `<script>self.__next_f.push([1,"${chunks.map((name) => String.raw`\"${chunk(name)}\"`).join(",")}"])</script></body></html>`;

const FRAMEWORK = `console.log("framework");${"a".repeat(900)}`;
const LESSON = `console.log("lesson");${"b".repeat(400)}`;
const FINDER = `console.log("finder");${"c".repeat(700)}`;
const CSS = `.band { margin: 0 } ${".x { color: red } ".repeat(20)}`;
const FONT_A = randomBytes(300);
const FONT_B = randomBytes(500);
const SMALL_LESSON = page("<h1>Small</h1>", ["framework.js", "lesson.js"]);
// Long and repetitive, so it is the largest lesson as written. The other is random text, so it is the largest once packed.
const LONG_LESSON = page(`<h1>Long</h1>${"<p>the same line</p>".repeat(400)}`, ["framework.js", "lesson.js"]);
const DENSE_LESSON = page(`<h1>Dense</h1>${randomBytes(1500).toString("hex")}`, ["framework.js"]);
const HOME = page("<h1>Home</h1>", ["framework.js", "finder.js"]);
const WORKER = `const CACHE = "fsad-precache-v1";${"d".repeat(200)}`;

const SITE: Record<string, string | Buffer> = {
  "index.html": HOME,
  "lessons/small/index.html": SMALL_LESSON,
  "lessons/long/index.html": LONG_LESSON,
  "lessons/dense/index.html": DENSE_LESSON,
  "lessons/long/index.txt": "page data",
  "_next/static/chunks/framework.js": FRAMEWORK,
  "_next/static/chunks/lesson.js": LESSON,
  "_next/static/chunks/finder.js": FINDER,
  "_next/static/chunks/site.css": CSS,
  "_next/static/media/a.woff2": FONT_A,
  "_next/static/media/b.woff2": FONT_B,
  "sw.js": WORKER,
};

let directory = "";
afterEach(() => rmSync(directory, { recursive: true, force: true }));

function makeOut(files: Record<string, string | Buffer>): string {
  directory = mkdtempSync(join(tmpdir(), "size-report-"));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(directory, name, ".."), { recursive: true });
    writeFileSync(join(directory, name), content);
  }
  return directory;
}

const total = (files: Record<string, string | Buffer>): number => Object.values(files).reduce((sum, content) => sum + Buffer.byteLength(content), 0);

describe("the budget", () => {
  it("has 11 measures, each with a limit", () => {
    expect(sizes.BUDGET.map(({ id, limit }) => [id, limit])).toEqual([
      ["js-all-gzip", 235_000],
      ["js-lesson-gzip", 200_000],
      ["css-gzip", 14_000],
      ["lesson-html-raw", 450_000],
      ["lesson-html-gzip", 110_000],
      ["home-html-gzip", 40_000],
      ["fonts", 260_000],
      ["worker-gzip", 16_000],
      ["total", 28_000_000],
      ["largest-file", 2 * 1024 * 1024],
      ["highlighter-in-chunks", 0],
    ]);
    expect(sizes.BUDGET.every(({ label }) => label.length > 0)).toBe(true);
    expect(Object.isFrozen(sizes.BUDGET)).toBe(true);
  });
});

describe("measure", () => {
  it("adds up every script, packed, and every sheet and font", async () => {
    const found = await sizes.measure(makeOut(SITE));
    expect(found["js-all-gzip"]?.bytes).toBe(gz(FRAMEWORK) + gz(LESSON) + gz(FINDER));
    expect(found["css-gzip"]?.bytes).toBe(gz(CSS));
    expect(found["fonts"]?.bytes).toBe(800);
  });

  it("counts for the lesson route only the scripts a lesson page names, each once", async () => {
    const found = await sizes.measure(makeOut(SITE));
    expect(found["js-lesson-gzip"]).toEqual({ bytes: gz(FRAMEWORK) + gz(LESSON), where: "lessons/long/index.html" });
  });

  it("finds the largest lesson page as written and the largest once packed, which can be 2 pages", async () => {
    const found = await sizes.measure(makeOut(SITE));
    expect(found["lesson-html-raw"]).toEqual({ bytes: Buffer.byteLength(LONG_LESSON), where: "lessons/long/index.html" });
    expect(found["lesson-html-gzip"]).toEqual({ bytes: gz(DENSE_LESSON), where: "lessons/dense/index.html" });
  });

  it("measures the home page, the worker, the whole folder and the largest file", async () => {
    const found = await sizes.measure(makeOut(SITE));
    expect(found["home-html-gzip"]?.bytes).toBe(gz(HOME));
    expect(found["worker-gzip"]?.bytes).toBe(gz(WORKER));
    expect(found["total"]?.bytes).toBe(total(SITE));
    expect(found["largest-file"]).toEqual({ bytes: Buffer.byteLength(LONG_LESSON), where: "lessons/long/index.html" });
  });

  it("finds no highlighter in the scripts of a clean build", async () => {
    expect((await sizes.measure(makeOut(SITE)))["highlighter-in-chunks"]).toEqual({ bytes: 0, where: null });
  });

  it("counts the whole chunk when the highlighter is in it", async () => {
    const withHighlighter = `${FRAMEWORK};function registerLanguage(e,n){}function highlightAuto(e){}`;
    const found = await sizes.measure(makeOut({ ...SITE, "_next/static/chunks/hl.js": withHighlighter }));
    expect(found["highlighter-in-chunks"]).toEqual({ bytes: Buffer.byteLength(withHighlighter), where: "_next/static/chunks/hl.js" });
  });

  it("knows the real highlighter when a chunk holds it", async () => {
    const core = readFileSync("node_modules/highlight.js/lib/core.js");
    const found = await sizes.measure(makeOut({ ...SITE, "_next/static/chunks/core.js": core }));
    expect(found["highlighter-in-chunks"]).toEqual({ bytes: core.byteLength, where: "_next/static/chunks/core.js" });
  });

  it("does not take highlighted code in a page for the highlighter", async () => {
    const files = { ...SITE, "lessons/small/index.html": page('<span class="hljs-keyword">def</span> registerLanguage', ["framework.js"]) };
    expect((await sizes.measure(makeOut(files)))["highlighter-in-chunks"]?.bytes).toBe(0);
  });

  it("fails with the reason when the build is missing or has no lesson, home page or worker", async () => {
    await expect(sizes.measure(join(tmpdir(), "size-report-no-such-folder"))).rejects.toThrow(/does not exist\. Run "npm run build" first\./);
    const without = (name: string) => Object.fromEntries(Object.entries(SITE).filter(([file]) => file !== name));
    await expect(sizes.measure(makeOut(without("sw.js")))).rejects.toThrow("size-report: the build has no sw.js.");
    rmSync(directory, { recursive: true, force: true });
    await expect(sizes.measure(makeOut(without("index.html")))).rejects.toThrow("size-report: the build has no index.html.");
    rmSync(directory, { recursive: true, force: true });
    const noLessons = Object.fromEntries(Object.entries(SITE).filter(([name]) => !name.startsWith("lessons/")));
    await expect(sizes.measure(makeOut(noLessons))).rejects.toThrow("size-report: the build has no lesson page.");
  });

  it("fails when a lesson page names a script the build does not hold", async () => {
    const files = { ...SITE, "lessons/small/index.html": page("<h1>Small</h1>", ["gone.js"]) };
    await expect(sizes.measure(makeOut(files))).rejects.toThrow("size-report: lessons/small/index.html names _next/static/chunks/gone.js, and the build has no such file.");
  });
});

describe("report and formatRow", () => {
  it("sets each measure against its limit, in the budget's order", async () => {
    const rows = await sizes.report(makeOut(SITE));
    expect(rows.map((row) => row.id)).toEqual(sizes.BUDGET.map((limit) => limit.id));
    expect(rows.every((row) => !row.over)).toBe(true);
  });

  it("is over only above the limit, never at it", async () => {
    const root = makeOut(SITE);
    const at = [{ id: "fonts", label: "Fonts", limit: 800 }];
    const under = [{ id: "fonts", label: "Fonts", limit: 799 }];
    expect((await sizes.report(root, at))[0]?.over).toBe(false);
    expect((await sizes.report(root, under))[0]?.over).toBe(true);
  });

  it("fails on a budget line it has no measure for", async () => {
    await expect(sizes.report(makeOut(SITE), [{ id: "images", label: "Images", limit: 1 }])).rejects.toThrow('size-report: no measure named "images".');
  });

  it("writes a row with its numbers, the file it came from and how far over it is", () => {
    const row = { id: "total", label: "The whole build", limit: 25_000_000, bytes: 1_234_567, where: null, over: false };
    expect(sizes.formatRow(row)).toBe("size-report: ok    The whole build: 1,234,567 of 25,000,000 bytes");
    expect(sizes.formatRow({ ...row, bytes: 26_590_254, over: true })).toBe("size-report: OVER  The whole build: 26,590,254 of 25,000,000 bytes, 1,590,254 over");
    expect(sizes.formatRow({ ...row, where: "lessons/w6/index.html" })).toBe("size-report: ok    The whole build: 1,234,567 of 25,000,000 bytes (lessons/w6/index.html)");
  });
});

describe("main", () => {
  const logs = () => ({ log: vi.fn<(line: string) => void>(), logError: vi.fn<(line: string) => void>() });
  const TIGHT = [{ id: "fonts", label: "Fonts", limit: 100 }, { id: "total", label: "The whole build", limit: 10_000_000 }];

  it("prints every measure and returns 0 when all are inside the budget", async () => {
    const { log, logError } = logs();
    expect(await sizes.main(["--check"], { root: makeOut(SITE), log, logError })).toBe(0);
    expect(logError).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(sizes.BUDGET.length + 1);
    expect(log).toHaveBeenLastCalledWith(`size-report: all ${sizes.BUDGET.length} measures are inside the budget`);
  });

  it("returns 1 with --check when a measure is over, and says how many", async () => {
    const { log, logError } = logs();
    expect(await sizes.main(["--check"], { root: makeOut(SITE), budget: TIGHT, log, logError })).toBe(1);
    expect(logError.mock.calls.map(([line]) => line)).toEqual([
      "size-report: OVER  Fonts: 800 of 100 bytes, 700 over",
      "size-report: 1 of 2 measures is over its budget",
    ]);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("reports the same miss without --check, and returns 0", async () => {
    const { log, logError } = logs();
    expect(await sizes.main([], { root: makeOut(SITE), budget: TIGHT, log, logError })).toBe(0);
    expect(logError).toHaveBeenLastCalledWith("size-report: 1 of 2 measures is over its budget");
  });

  it("counts more than 1 miss", async () => {
    const { log, logError } = logs();
    const tighter = [{ id: "fonts", label: "Fonts", limit: 100 }, { id: "total", label: "The whole build", limit: 10 }];
    expect(await sizes.main(["--check"], { root: makeOut(SITE), budget: tighter, log, logError })).toBe(1);
    expect(logError).toHaveBeenLastCalledWith("size-report: 2 of 2 measures are over their budgets");
    expect(log).not.toHaveBeenCalled();
  });

  it("returns 2 on an argument it does not know, and measures nothing", async () => {
    for (const args of [["--chek"], ["--check", "out"], ["out"]]) {
      const { log, logError } = logs();
      expect(await sizes.main(args, { root: join(tmpdir(), "size-report-no-such-folder"), log, logError })).toBe(2);
      expect(logError).toHaveBeenLastCalledWith(sizes.USAGE);
      expect(log).not.toHaveBeenCalled();
    }
    expect(sizes.USAGE).toBe("Usage: node scripts/size-report.mjs [--check]");
  });

  it("returns 1 and gives the reason when there is no build to measure", async () => {
    const { log, logError } = logs();
    expect(await sizes.main(["--check"], { root: join(tmpdir(), "size-report-no-such-folder"), log, logError })).toBe(1);
    expect(logError.mock.calls[0]?.[0]).toMatch(/^size-report: .* does not exist\. Run "npm run build" first\.$/);
  });
});
