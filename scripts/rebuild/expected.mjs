// The totals the finished tree must reach. They aren't written in any
// script: they're read from the course's own "what was tested" page.
import { RebuildError } from "./errors.mjs";

const PYTHON_TOTAL = /passes (\d+) tests, and (\d+) are skipped/;
const TYPESCRIPT_TOTAL = /^(\d+) tests and the type check pass/;

/** The plain text of a run of inline nodes. */
const plain = (nodes) => nodes.map((node) => ("children" in node ? plain(node.children) : node.text)).join("");

/** The one place the page states a total, or an error that says how many places do. */
function only(paragraphs, pattern, what) {
  const matches = paragraphs.flatMap((text) => [...text.matchAll(new RegExp(pattern.source, "g"))]);
  if (matches.length !== 1) throw new RebuildError(`the tested page states the ${what} total ${matches.length} times. It must state it exactly once.`);
  return matches[0];
}

/**
 * The totals stated on the tested page, checked against the lessons' own
 * counts: the last whole-suite count plus every single-file count after it
 * must equal the Python total, and that lesson's skipped count must equal
 * the page's.
 *
 * @param {import("../../src/content/types.ts").Course} course
 * @param {readonly import("../../src/content/stated-counts.ts").StatedCount[]} counts From `statedCounts(course)`.
 * @returns {{ python: { passed: number, skipped: number }, typescript: { passed: number, skipped: number } }}
 * @throws {RebuildError} when a total is missing, stated twice, or disagrees with the lessons.
 */
export function expectedTotals(course, counts) {
  const paragraphs = course.pages.tested.blocks.flatMap((block) => (block.kind === "paragraph" ? [plain(block.text)] : []));
  const python = only(paragraphs, PYTHON_TOTAL, "Python");
  const typescript = only(paragraphs, TYPESCRIPT_TOTAL, "TypeScript");
  const totals = { python: { passed: Number(python[1]), skipped: Number(python[2]) }, typescript: { passed: Number(typescript[1]), skipped: 0 } };

  const lastSuite = counts.findLastIndex((count) => count.kind === "python-suite");
  const suite = counts[lastSuite];
  if (!suite) throw new RebuildError("no lesson states a count for the whole Python suite");
  const after = counts.slice(lastSuite + 1).filter((count) => count.kind === "python-file");
  const sum = suite.passed + after.reduce((total, count) => total + count.passed, 0);
  if (sum !== totals.python.passed || suite.skipped !== totals.python.skipped) {
    throw new RebuildError(`the lessons add up to ${sum} passed and ${suite.skipped} skipped (${suite.lessonId} states ${suite.passed}, and ${after.length} later lessons add the rest), and the tested page states ${totals.python.passed} and ${totals.python.skipped}`);
  }
  return totals;
}
