import { NotFoundError } from "./content-errors.ts";
import { courseLessons } from "./walk-course.ts";
import type { Course, Lesson, ReferenceFile, Stage } from "./types.ts";

/** Lookups by id. Each throws `NotFoundError` when the course has no such thing. */
export interface CourseIndex {
  readonly getStage: (id: string) => Stage;
  readonly getLesson: (id: string) => Lesson;
  readonly getFile: (id: string) => ReferenceFile;
}

/**
 * Index a course by stage id, lesson id and reference file id. Ids are unique
 * across the course (validator rule V3), so each lookup has 1 answer.
 */
export function courseIndex(course: Course): CourseIndex {
  const lessons = courseLessons(course);
  const stages = new Map(course.stages.map((stage) => [stage.id, stage]));
  const byLesson = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const files = new Map(lessons.flatMap((lesson) => lesson.files).map((file) => [file.id, file]));
  return {
    getStage: (id) => {
      const stage = stages.get(id);
      if (!stage) throw new NotFoundError("stage", id);
      return stage;
    },
    getLesson: (id) => {
      const lesson = byLesson.get(id);
      if (!lesson) throw new NotFoundError("lesson", id);
      return lesson;
    },
    getFile: (id) => {
      const file = files.get(id);
      if (!file) throw new NotFoundError("file", id);
      return file;
    },
  };
}
