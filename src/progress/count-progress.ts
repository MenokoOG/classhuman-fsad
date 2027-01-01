import type { LessonIndex, ProgressIndex } from "./progress-index";
import type { ProgressList, ProgressState } from "./progress-types";

/**
 * The numbers the pages show. They are worked out from the state and the
 * course each time and never stored. Every total comes from the course, so
 * a saved id the course does not have counts toward nothing.
 */

export interface ProgressCount {
  readonly done: number;
  readonly total: number;
}

function countOf(ticked: readonly string[], ids: readonly string[]): ProgressCount {
  const saved = new Set(ticked);
  return { done: ids.filter((id) => saved.has(id)).length, total: ids.length };
}

const lessonIds = (lessons: readonly LessonIndex[]): string[] => lessons.map((lesson) => lesson.id);

/** Lessons done of every lesson in the course. */
export function countCourseLessons(state: ProgressState, index: ProgressIndex): ProgressCount {
  return countOf(state.completedLessons, lessonIds(index.lessons));
}

/** Lessons done of the lessons in one stage. 0 of 0 for a stage the course does not have. */
export function countStageLessons(state: ProgressState, index: ProgressIndex, stageId: string): ProgressCount {
  return countOf(state.completedLessons, lessonIds(index.lessons.filter((lesson) => lesson.stageId === stageId)));
}

/**
 * Boxes ticked of one lesson's steps plus criteria. The lesson's own "Done"
 * box is not one of them. 0 of 0 for a lesson the course does not have.
 */
export function countLessonBoxes(state: ProgressState, index: ProgressIndex, lessonId: string): ProgressCount {
  const lesson = index.lessons.find((candidate) => candidate.id === lessonId);
  if (!lesson) return { done: 0, total: 0 };
  const steps = countOf(state.doneSteps, lesson.stepIds);
  const criteria = countOf(state.metCriteria, lesson.criterionIds);
  return { done: steps.done + criteria.done, total: steps.total + criteria.total };
}

/** The 3 counts of the Progress page: lessons, steps and criteria across the course. */
export function countLists(state: ProgressState, index: ProgressIndex): Readonly<Record<ProgressList, ProgressCount>> {
  return {
    completedLessons: countCourseLessons(state, index),
    doneSteps: countOf(state.doneSteps, index.lessons.flatMap((lesson) => lesson.stepIds)),
    metCriteria: countOf(state.metCriteria, index.lessons.flatMap((lesson) => lesson.criterionIds)),
  };
}
