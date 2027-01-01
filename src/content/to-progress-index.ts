import type { ProgressIndex } from "../progress/progress-index.ts";
import { courseLessons, lessonSteps } from "./walk-course.ts";
import type { Course } from "./types.ts";

/**
 * Build time only. The few course facts the progress units use in the
 * browser: the course id and version, and each lesson's step and criterion
 * ids in course order. No lesson text goes into it.
 */
export function toProgressIndex(course: Course): ProgressIndex {
  return {
    id: course.id,
    version: course.version,
    lessons: courseLessons(course).map((lesson) => ({
      id: lesson.id,
      stageId: lesson.stageId,
      stepIds: lessonSteps(lesson).map((step) => step.id),
      criterionIds: lesson.steps.flatMap((block) => (block.kind === "criteria" ? block.items.map((item) => item.id) : [])),
    })),
  };
}
