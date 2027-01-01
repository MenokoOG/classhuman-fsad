/**
 * The few course facts the progress units need in the browser: which lesson,
 * step and criterion ids exist, and which stage a lesson is in. Built from
 * the content at build time by `src/content/to-progress-index.ts`. No lesson
 * text travels in it.
 */

export interface LessonIndex {
  readonly id: string;
  readonly stageId: string;
  /** Step ids in lesson order: `<lessonId>-s<n>`, n from 1. */
  readonly stepIds: readonly string[];
  /** Criterion ids in lesson order: `<lessonId>-c<n>`, n from 1. */
  readonly criterionIds: readonly string[];
}

export interface ProgressIndex {
  /** The course id. */
  readonly id: string;
  /** The course's content version. */
  readonly version: string;
  /** Every lesson, in course order. */
  readonly lessons: readonly LessonIndex[];
}
