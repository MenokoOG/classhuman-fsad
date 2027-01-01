import { courseLessons, lessonSteps } from "./walk-course.ts";
import type { Course, InlineText } from "./types.ts";

/** Which test run a count is about: the whole Python suite, 1 Python test file, or the TypeScript suite. */
export type StatedCountKind = "python-suite" | "python-file" | "typescript-suite";

/** A test count a lesson states in a step's check. */
export interface StatedCount {
  readonly lessonId: string;
  readonly stepId: string;
  readonly kind: StatedCountKind;
  readonly passed: number;
  /** 0 when the check names none. Only a whole-suite count may name skipped tests. */
  readonly skipped: number;
  /** The file line of the `Check: ` item. */
  readonly line: number;
}

/** The 3 wordings a lesson states a test count in: the text right before the code span, and what the code span must be. */
const PHRASES: readonly { readonly ending: string; readonly kind: StatedCountKind; readonly code: RegExp }[] = [
  { ending: "pytest says ", kind: "python-suite", code: /^(\d+) passed(?:, (\d+) skipped)?$/ },
  { ending: "pytest reports ", kind: "python-file", code: /^(\d+) passed$/ },
  { ending: "vitest reports ", kind: "typescript-suite", code: /^(\d+) passed$/ },
];

/** Every count in one check: a text node that ends with a phrase, directly followed by a matching code node. */
function countsIn(text: InlineText): Pick<StatedCount, "kind" | "passed" | "skipped">[] {
  const found: Pick<StatedCount, "kind" | "passed" | "skipped">[] = [];
  text.forEach((node, index) => {
    const after = text[index + 1];
    if (node.kind !== "text" || after?.kind !== "code") return;
    for (const phrase of PHRASES) {
      const match = node.text.endsWith(phrase.ending) ? phrase.code.exec(after.text) : null;
      if (match) found.push({ kind: phrase.kind, passed: Number(match[1]), skipped: Number(match[2] ?? 0) });
    }
  });
  return found;
}

/**
 * The test counts the lessons state, in course order. Only
 * `Check: ` items are read. Checks with other wording, such as the live-server
 * checks, state no count. The rebuild script runs the tests and compares.
 */
export function statedCounts(course: Course): StatedCount[] {
  return courseLessons(course).flatMap((lesson) =>
    lessonSteps(lesson).flatMap((step) =>
      step.items.flatMap((item) => (item.kind === "check" ? countsIn(item.text).map((count) => ({ lessonId: lesson.id, stepId: step.id, ...count, line: item.line })) : [])),
    ),
  );
}
