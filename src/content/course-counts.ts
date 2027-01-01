import { courseLessons, lessonSteps, placedBlocks } from "./walk-course.ts";
import type { Course, CourseCounts } from "./types.ts";

/**
 * Count what the course holds. Validator rule V28 compares these 8 numbers
 * with the ones written in the course.md header, so content can't shrink or
 * grow by accident.
 */
export function courseCounts(course: Course): CourseCounts {
  const lessons = courseLessons(course);
  const steps = lessons.flatMap(lessonSteps);
  const blocks = placedBlocks(course).map((placed) => placed.block);
  const sum = (count: (block: (typeof blocks)[number]) => number): number => blocks.reduce((total, block) => total + count(block), 0);
  return {
    stages: course.stages.length,
    lessons: lessons.length,
    steps: steps.length,
    breakSteps: steps.filter((step) => step.breakIt).length,
    criteria: sum((block) => (block.kind === "criteria" ? block.items.length : 0)),
    reveals: sum((block) => (block.kind === "reveal" ? 1 : 0)),
    files: lessons.reduce((total, lesson) => total + lesson.files.length, 0),
    notTested: sum((block) => (block.kind === "facts" ? block.rows.filter((row) => row.kind === "not-tested").length : 0)),
  };
}
