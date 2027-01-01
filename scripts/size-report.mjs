// Measure the build in out/ against the size budget, and print 1 line per measure.
// Run it after the build. With --check it exits 1 when a measure is over, so a
// build that grew past the budget fails before it ships.
// Raising a limit takes a line in CHANGELOG.md that says why.
// "gzip" is each file packed alone at zlib's default level, then added up.
// Usage: node scripts/size-report.mjs [--check]
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
// Node 24 strips types natively, so the TypeScript constant is imported as is.
import { BASE_PATH } from "../src/lib/site-config.ts";
import { MAX_FILE_BYTES } from "./build-service-worker.mjs";
import { isInvokedDirectly } from "./smoke-check.mjs";

export const USAGE = "Usage: node scripts/size-report.mjs [--check]";

const ROOT = resolve(fileURLToPath(new URL("../out", import.meta.url)));
const CHECK_FLAG = "--check";
const SCRIPTS = "_next/static/";
const HOME = "index.html";
const WORKER = "sw.js";
const LESSON_PAGE = /^lessons\/[^/]+\/index\.html$/;

/**
 * The budget, in bytes. The 3 page limits were set before the first build.
 * The whole build was first guessed at 25 MB and measured at 26.6 MB, so that limit was raised once.
 * The largest-file limit is the cap the service worker builder enforces.
 *
 * @type {ReadonlyArray<{ readonly id: string, readonly label: string, readonly limit: number }>}
 */
export const BUDGET = Object.freeze([
  { id: "js-all-gzip", label: "All JavaScript, gzip", limit: 235_000 },
  { id: "js-lesson-gzip", label: "JavaScript a lesson page loads, gzip", limit: 200_000 },
  { id: "css-gzip", label: "All CSS, gzip", limit: 14_000 },
  { id: "lesson-html-raw", label: "Largest lesson page", limit: 450_000 },
  { id: "lesson-html-gzip", label: "Largest lesson page, gzip", limit: 110_000 },
  { id: "home-html-gzip", label: "Home page, gzip", limit: 40_000 },
  { id: "fonts", label: "Fonts, all woff2 files", limit: 260_000 },
  { id: "worker-gzip", label: "Service worker, gzip", limit: 16_000 },
  { id: "total", label: "The whole build", limit: 28_000_000 },
  { id: "largest-file", label: "Largest single file", limit: MAX_FILE_BYTES },
  { id: "highlighter-in-chunks", label: "Code highlighter in a script the browser loads", limit: 0 },
]);

/**
 * Names the highlighter keeps after it's minified: they're property names and messages.
 * The site colors code at build time, so no script the browser loads should hold them.
 */
const HIGHLIGHTER = /\bhighlightAuto\b|\bregisterLanguage\b|classPrefix:\s*["']hljs-/;

const gzipBytes = (content) => gzipSync(content).byteLength;

async function listFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await listFiles(path)));
    else found.push(path);
  }
  return found;
}

/** The scripts a page names, by a script tag or in its inline data, as paths inside the build. */
function scriptsNamedIn(html) {
  const prefix = `${BASE_PATH}/${SCRIPTS}`;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const names = [...html.matchAll(new RegExp(`${escaped}[^"'\\\\\\s<>]+\\.js`, "g"))].map((found) => found[0].slice(BASE_PATH.length + 1));
  return [...new Set(names)].sort();
}

/** The larger of 2 findings. The first one stays on a tie, so the result doesn't depend on chance. */
const larger = (best, bytes, where) => (best === null || bytes > best.bytes ? { bytes, where } : best);

/**
 * Measure a build folder.
 *
 * @param {string} root The build folder.
 * @returns {Promise<Record<string, { bytes: number, where: string | null }>>} A finding per budget id. `where` names the file a largest-of finding came from.
 * @throws {Error} when the folder, the home page, the worker or every lesson page is missing, or a lesson page names a script that isn't there.
 */
export async function measure(root) {
  const info = await stat(root).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`size-report: ${root} does not exist. Run "npm run build" first.`);
  const files = new Map();
  for (const file of (await listFiles(root)).sort()) files.set(relative(root, file).split(sep).join("/"), await readFile(file));
  for (const required of [HOME, WORKER]) if (!files.has(required)) throw new Error(`size-report: the build has no ${required}.`);

  const sum = { js: 0, css: 0, fonts: 0, total: 0, highlighter: 0 };
  let largest = null;
  let highlighterIn = null;
  const packed = new Map();
  for (const [name, content] of files) {
    sum.total += content.byteLength;
    largest = larger(largest, content.byteLength, name);
    if (name.endsWith(".css")) sum.css += gzipBytes(content);
    if (name.endsWith(".woff2")) sum.fonts += content.byteLength;
    if (!name.startsWith(SCRIPTS) || !name.endsWith(".js")) continue;
    packed.set(name, gzipBytes(content));
    sum.js += packed.get(name);
    if (HIGHLIGHTER.test(content.toString("utf8"))) {
      sum.highlighter += content.byteLength;
      highlighterIn ??= name;
    }
  }

  let lessonRaw = null;
  let lessonGzip = null;
  let lessonScripts = null;
  for (const [name, content] of files) {
    if (!LESSON_PAGE.test(name)) continue;
    lessonRaw = larger(lessonRaw, content.byteLength, name);
    lessonGzip = larger(lessonGzip, gzipBytes(content), name);
    let scripts = 0;
    for (const script of scriptsNamedIn(content.toString("utf8"))) {
      if (!packed.has(script)) throw new Error(`size-report: ${name} names ${script}, and the build has no such file.`);
      scripts += packed.get(script);
    }
    lessonScripts = larger(lessonScripts, scripts, name);
  }
  if (lessonRaw === null) throw new Error("size-report: the build has no lesson page.");

  return {
    "js-all-gzip": { bytes: sum.js, where: null },
    "js-lesson-gzip": lessonScripts,
    "css-gzip": { bytes: sum.css, where: null },
    "lesson-html-raw": lessonRaw,
    "lesson-html-gzip": lessonGzip,
    "home-html-gzip": { bytes: gzipBytes(files.get(HOME)), where: null },
    fonts: { bytes: sum.fonts, where: null },
    "worker-gzip": { bytes: gzipBytes(files.get(WORKER)), where: null },
    total: { bytes: sum.total, where: null },
    "largest-file": largest,
    "highlighter-in-chunks": { bytes: sum.highlighter, where: highlighterIn },
  };
}

/**
 * Set each measure against its limit, in the budget's order.
 *
 * @param {string} root The build folder.
 * @param {ReadonlyArray<{ readonly id: string, readonly label: string, readonly limit: number }>} [budget]
 * @returns {Promise<Array<{ id: string, label: string, limit: number, bytes: number, where: string | null, over: boolean }>>}
 * @throws {Error} when the build can't be measured, or the budget names a measure that doesn't exist.
 */
export async function report(root, budget = BUDGET) {
  const found = await measure(root);
  return budget.map(({ id, label, limit }) => {
    const finding = found[id];
    if (!finding) throw new Error(`size-report: no measure named "${id}".`);
    return { id, label, limit, bytes: finding.bytes, where: finding.where, over: finding.bytes > limit };
  });
}

const count = (bytes) => bytes.toLocaleString("en-US");

/**
 * One output line for a measure.
 *
 * @param {{ label: string, limit: number, bytes: number, where: string | null, over: boolean }} row
 * @returns {string}
 */
export function formatRow(row) {
  const numbers = `${row.label}: ${count(row.bytes)} of ${count(row.limit)} bytes`;
  const over = row.over ? `, ${count(row.bytes - row.limit)} over` : "";
  const where = row.where === null ? "" : ` (${row.where})`;
  return `size-report: ${row.over ? "OVER  " : "ok    "}${numbers}${over}${where}`;
}

/**
 * Measure, print and judge. Returns the process exit code: 0 when every measure is inside the
 * budget or no check was asked for, 1 when --check finds a miss or the build can't be measured,
 * 2 when an argument is bad.
 *
 * @param {ReadonlyArray<string>} args Command line arguments after the script name.
 * @param {{ root?: string, budget?: typeof BUDGET, log?: (line: string) => void, logError?: (line: string) => void }} [options]
 * @returns {Promise<number>}
 */
export async function main(args, options = {}) {
  const { root = ROOT, budget = BUDGET, log = console.log, logError = console.error } = options;
  if (args.length > 1 || (args.length === 1 && args[0] !== CHECK_FLAG)) {
    logError(`size-report: expected no argument, or ${CHECK_FLAG} alone.`);
    logError(USAGE);
    return 2;
  }
  let rows;
  try {
    rows = await report(root, budget);
  } catch (error) {
    logError(error instanceof Error ? error.message : `size-report: ${String(error)}`);
    return 1;
  }
  for (const row of rows) (row.over ? logError : log)(formatRow(row));
  const misses = rows.filter((row) => row.over).length;
  if (misses === 0) {
    log(`size-report: all ${rows.length} measures are inside the budget`);
    return 0;
  }
  logError(`size-report: ${misses} of ${rows.length} measures ${misses === 1 ? "is over its budget" : "are over their budgets"}`);
  return args[0] === CHECK_FLAG ? 1 : 0;
}

if (isInvokedDirectly(process.argv[1], import.meta.url)) process.exitCode = await main(process.argv.slice(2));
