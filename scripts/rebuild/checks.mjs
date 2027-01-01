// Run a test and turn what it printed into a row of the counts table.
import { matches, parsePytest, parseVitest, pytestSummary, showCounts, vitestSummary } from "./results.mjs";

const output = (result) => `${result.stdout}\n${result.stderr}`;
const stated = (count) => showCounts({ passed: count.passed, skipped: count.skipped, failed: 0, errors: 0 });
const exit = (result) => (result.code === 0 ? "" : ` (exit ${result.code ?? "none"})`);
/** Log the runner's own summary line, as printed, so a reader of the log needn't trust the parser. */
const said = (log, summary) => log(`said   ${summary ?? "no summary line"}`);

/**
 * @typedef {{ lesson: string, what: string, stated: string, real: string, ok: boolean | null, seconds: number | null, detail: string | null }} Row
 *   `detail` is the tail of the tool's output, kept only for a row that differs.
 */

/** A row for a test run that was left out because of `--repo`. */
export function leftOut(lesson, what, count) {
  return { lesson, what, stated: count ? stated(count) : "none stated", real: "", ok: null, seconds: null, detail: null };
}

/**
 * Run pytest on the whole suite or on 1 file, and compare with a stated count.
 *
 * @param {ReturnType<typeof import("./tool-commands.mjs").toolCommands>} commands
 * @param {string} lesson The row's label.
 * @param {{ passed: number, skipped: number, testFile?: string | null }} count
 * @param {(line: string) => void} log
 * @returns {Promise<Row>}
 */
export async function pythonRow(commands, lesson, count, log) {
  const testFile = count.testFile ?? null;
  const result = await commands.pytest(testFile);
  said(log, pytestSummary(output(result)));
  const found = parsePytest(output(result));
  const ok = matches(count, found, result.code);
  return { lesson, what: testFile === null ? "pytest, whole suite" : `pytest ${testFile}`, stated: stated(count), real: `${showCounts(found)}${exit(result)}`, ok, seconds: result.ms / 1000, detail: ok ? null : commands.tail(result) };
}

/**
 * Run the TypeScript checks: the type check when asked, then vitest.
 * With no stated count, vitest only has to pass, and its count is recorded.
 *
 * @param {ReturnType<typeof import("./tool-commands.mjs").toolCommands>} commands
 * @param {string} lesson The row's label.
 * @param {{ passed: number, skipped: number } | null} count
 * @param {boolean} typeCheck Run `npm run check` first.
 * @param {(line: string) => void} log
 * @returns {Promise<Row[]>}
 */
export async function typescriptRows(commands, lesson, count, typeCheck, log) {
  const rows = [];
  if (typeCheck) {
    const check = await commands.npmCheck();
    rows.push({ lesson, what: "npm run check", stated: "clean", real: check.code === 0 ? "clean" : `exit ${check.code ?? "none"}`, ok: check.code === 0, seconds: check.ms / 1000, detail: check.code === 0 ? null : commands.tail(check) });
  }
  const result = await commands.npmTest();
  said(log, vitestSummary(output(result)));
  const found = parseVitest(output(result));
  const ok = count ? matches(count, found, result.code) : found !== null && result.code === 0 && found.failed === 0 && found.errors === 0;
  rows.push({ lesson, what: "npm test", stated: count ? stated(count) : "none stated", real: `${showCounts(found)}${exit(result)}`, ok, seconds: result.ms / 1000, detail: ok ? null : commands.tail(result) });
  return rows;
}
