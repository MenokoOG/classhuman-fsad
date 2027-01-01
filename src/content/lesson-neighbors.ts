import { NotFoundError } from "./content-errors.ts";
import { courseLessons } from "./walk-course.ts";
import type { Course, Lesson } from "./types.ts";

export interface LessonNeighbors {
  readonly previous: Lesson | null;
  readonly next: Lesson | null;
}

/**
 * Where "previous" and "next" lead from a lesson. Lessons run in course order,
 * across stage borders: the last lesson of a stage leads to the first of the next.
 *
 * @throws NotFoundError when the course has no such lesson.
 */
export function lessonNeighbors(course: Course, lessonId: string): LessonNeighbors {
  const all = courseLessons(course);
  const position = all.findIndex((lesson) => lesson.id === lessonId);
  if (position === -1) throw new NotFoundError("lesson", lessonId);
  return { previous: all[position - 1] ?? null, next: all[position + 1] ?? null };
}
