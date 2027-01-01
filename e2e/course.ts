import { loadCourse } from "../src/content/load-course";
import { toProgressIndex } from "../src/content/to-progress-index";
import { courseLessons } from "../src/content/walk-course";
import type { Lesson } from "../src/content/types";

/** The course as the build sees it, so tests assert against the real content files. */
export const course = loadCourse();
export const lessons = courseLessons(course);
/** The step and criterion ids of each lesson, as the site counts them. */
export const index = toProgressIndex(course);

export function lessonOf(id: string): Lesson {
  const found = lessons.find((lesson) => lesson.id === id);
  if (!found) throw new Error(`content has no lesson ${id}`);
  return found;
}

/** Every page of the site that isn't the not-found page, as a path the base URL completes. */
export const ROUTES: readonly string[] = [
  "./",
  ...course.stages.map((stage) => `./stages/${stage.id}/`),
  ...lessons.map((lesson) => `./lessons/${lesson.id}/`),
  ...["exam-maps", "find", "tested", "about", "progress", "how-it-works", "offline"].map((name) => `./${name}/`),
];
export const MISSING = "./no-such-page/";

/** Split a list into `parts` lists of about the same size, so a check of every page can run in several workers. */
export function split<T>(items: readonly T[], parts: number): T[][] {
  return Array.from({ length: parts }, (_, part) => items.filter((_item, at) => at % parts === part));
}
