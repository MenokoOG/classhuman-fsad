import { countLists } from "@/progress/count-progress";
import { findUnknownItems } from "@/progress/find-unknown-items";
import type { ProgressIndex } from "@/progress/progress-index";
import type { ProgressState } from "@/progress/progress-types";

/** A number with its noun, singular for 1. */
export const countOf = (number: number, one: string, many: string): string => `${number} ${number === 1 ? one : many}`;

/**
 * What a progress state holds, in words: "2 lessons done, 3 steps done and
 * 1 criterion met". Saved ids the course does not have are counted apart,
 * because they count toward none of the 3 numbers.
 */
export function progressWords(state: ProgressState, course: ProgressIndex): string {
  const counts = countLists(state, course);
  const unknown = findUnknownItems(state, course).length;
  const parts = [
    `${countOf(counts.completedLessons.done, "lesson", "lessons")} done`,
    `${countOf(counts.doneSteps.done, "step", "steps")} done`,
    `${countOf(counts.metCriteria.done, "criterion", "criteria")} met`,
  ];
  if (unknown > 0) parts.push(`${countOf(unknown, "item", "items")} this course no longer has`);
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
