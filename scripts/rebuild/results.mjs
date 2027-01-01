// Read the summary a test runner prints, and compare it with a stated count.

/** Color codes a runner adds when it thinks a person is watching. */
const COLOR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, "g");
const PYTEST_SUMMARY = /^(?:=+ )?(.*?) in \d+(?:\.\d+)?s(?: \([\d:]+\))?(?: =+)?$/;
const VITEST_SUMMARY = /^\s*Tests\s+(.+?)\s+\((\d+)\)\s*$/;
const ITEM = /(\d+) ([a-z]+(?: fail)?)/g;

/**
 * @typedef {{ passed: number, failed: number, skipped: number, errors: number, other?: string[] }} Counts
 *   `other` holds each count no lesson states, such as `5 deselected` or `1 xpassed`, as printed.
 */

function tally(text) {
  const counts = { passed: 0, failed: 0, skipped: 0, errors: 0 };
  const other = [];
  for (const [whole, number, word] of text.matchAll(ITEM)) {
    if (word === "passed" || word === "failed") counts[word] += Number(number);
    else if (word === "skipped" || word === "todo") counts.skipped += Number(number);
    else if (word === "error" || word === "errors") counts.errors += Number(number);
    else if (word !== "warning" && word !== "warnings") other.push(whole);
  }
  return other.length > 0 ? { ...counts, other } : counts;
}

/** Every line of a runner's output, with color codes and outer spaces removed. */
const linesOf = (output) => output.replace(COLOR, "").split("\n").map((line) => line.trim());

/**
 * pytest's last summary line, such as `342 passed, 3 skipped in 41.20s`.
 *
 * @param {string} output What pytest printed.
 * @returns {string | null} Null when there is no summary line.
 */
export function pytestSummary(output) {
  return linesOf(output).findLast((line) => PYTEST_SUMMARY.test(line) && (/\d+ (?:passed|failed|skipped|errors?|warnings?|deselected|xfailed|xpassed)\b/.test(line) || line.includes("no tests ran"))) ?? null;
}

/**
 * vitest's `Tests` line, such as `Tests  39 passed (39)`.
 *
 * @param {string} output What vitest printed.
 * @returns {string | null} Null when there is no such line.
 */
export function vitestSummary(output) {
  return linesOf(output).findLast((line) => VITEST_SUMMARY.test(line)) ?? null;
}

/**
 * The counts in pytest's summary line.
 *
 * @param {string} output What pytest printed.
 * @returns {Counts | null} Null when there is no summary line.
 */
export function parsePytest(output) {
  const summary = pytestSummary(output);
  return summary === null ? null : tally(PYTEST_SUMMARY.exec(summary)?.[1] ?? "");
}

/**
 * The counts in vitest's `Tests` line.
 *
 * @param {string} output What vitest printed.
 * @returns {Counts | null} Null when there is no such line.
 */
export function parseVitest(output) {
  const summary = vitestSummary(output);
  return summary === null ? null : tally(VITEST_SUMMARY.exec(summary)?.[1] ?? "");
}

/** `342 passed, 3 skipped`, with failures and errors added when there are any. */
export function showCounts(counts) {
  if (counts === null) return "no summary line";
  const extra = [counts.skipped > 0 ? `${counts.skipped} skipped` : "", counts.failed > 0 ? `${counts.failed} failed` : "", counts.errors > 0 ? `${counts.errors} errors` : "", ...(counts.other ?? [])].filter(Boolean);
  return [`${counts.passed} passed`, ...extra].join(", ");
}

/** True when a run holds passed and skipped tests only. */
export const clean = (found) => found.failed === 0 && found.errors === 0 && found.other === undefined;

/**
 * True when a run matches a stated count exactly: the same passed and
 * skipped numbers, nothing failed, no error, no other kind of count, and exit code 0.
 *
 * @param {{ passed: number, skipped: number }} stated
 * @param {Counts | null} found
 * @param {number | null} code The runner's exit code.
 */
export function matches(stated, found, code) {
  return found !== null && code === 0 && found.passed === stated.passed && found.skipped === stated.skipped && clean(found);
}
