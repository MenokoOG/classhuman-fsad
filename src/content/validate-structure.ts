import { ContentError } from "./content-errors.ts";
import { courseLessons } from "./walk-course.ts";
import type { Course } from "./types.ts";

const twoDigits = (order: number): string => String(order).padStart(2, "0");
/** The part of a path `back` places from its end: 1 is the file name, 2 is its folder. */
const part = (file: string, back: number): string => file.split("/").at(-back) ?? "";

/** Rule V2, first half: `order` values are 1 to n, each once. */
function orderFaults(what: string, items: readonly { readonly order: number; readonly file: string }[]): ContentError[] {
  const seen = new Set<number>();
  return items.flatMap((item) => {
    const bad = !Number.isInteger(item.order) || item.order < 1 || item.order > items.length || seen.has(item.order);
    seen.add(item.order);
    return bad ? [new ContentError(item.file, 0, "V2", `${what} order values run 1 to ${items.length} with no gap or repeat; this one is ${item.order}`)] : [];
  });
}

/** Rule V2, second half: folder and file names, read from each value's `file`. */
function nameFaults(course: Course): ContentError[] {
  const errors: ContentError[] = [];
  for (const stage of course.stages) {
    const name = `${twoDigits(stage.order)}-${stage.id}`;
    if (part(stage.file, 2) !== name) {
      errors.push(new ContentError(stage.file, 0, "V2", `the folder of stage "${stage.id}" with order ${stage.order} is named "${name}", not "${part(stage.file, 2)}"`));
    }
    for (const lesson of stage.lessons) {
      if (part(lesson.file, 1) !== `${lesson.id}.md`) {
        errors.push(new ContentError(lesson.file, 0, "V2", `the file of lesson "${lesson.id}" is named "${lesson.id}.md", not "${part(lesson.file, 1)}"`));
      }
    }
  }
  return errors;
}

/** Rule V3: the second use of an id is the fault. */
function repeatFaults(what: string, items: readonly { readonly id: string; readonly file: string; readonly line: number }[]): ContentError[] {
  const seen = new Set<string>();
  return items.flatMap((item) => {
    const repeat = seen.has(item.id);
    seen.add(item.id);
    return repeat ? [new ContentError(item.file, item.line, "V3", `the ${what} id "${item.id}" is used twice`)] : [];
  });
}

/** Rules V21 and V23 for the flight map in course.md. */
function mapFaults(course: Course): ContentError[] {
  const fault = (rule: string, detail: string): ContentError => new ContentError(course.file, 0, rule, detail);
  const errors = course.mapRows.filter((row) => row.stageIds.length === 0).map((row) => fault("V21", `the map row "${row.title}" has no stage`));
  if (course.mapRows.length === 0) errors.push(fault("V21", "the map has no row"));
  const listed = course.mapRows.flatMap((row) => row.stageIds);
  const stageIds = new Set(course.stages.map((stage) => stage.id));
  for (const id of stageIds) {
    const times = listed.filter((stageId) => stageId === id).length;
    if (times !== 1) errors.push(fault("V23", `the map lists the stage "${id}" ${times} times; it belongs in exactly 1 row`));
  }
  for (const id of new Set(listed)) {
    if (!stageIds.has(id)) errors.push(fault("V23", `the map names "${id}", which isn't a stage`));
  }
  return errors;
}

/** Rules V21 and V24 for the problem finder. */
function finderFaults(course: Course): ContentError[] {
  const { file, situations } = course.finder;
  const lessons = new Map(courseLessons(course).map((lesson) => [lesson.id, lesson]));
  const errors = situations.length === 0 ? [new ContentError(file, 0, "V21", "the finder has no situation")] : [];
  for (const situation of situations) {
    if (situation.hits.length === 0) errors.push(new ContentError(file, 0, "V21", `the situation "${situation.text}" has no hit`));
    for (const hit of situation.hits) {
      const lesson = lessons.get(hit.lessonId);
      if (!lesson) errors.push(new ContentError(file, 0, "V24", `the hit "${hit.lessonId}" names no lesson`));
      else if (lesson.finderLabel === null) errors.push(new ContentError(file, 0, "V24", `the hit "${hit.lessonId}" names a lesson with no finderLabel`));
    }
  }
  return errors;
}

/** The rules about how the course's parts fit together: V2, V3, V23, V24, and V21 for the map and the finder. */
export function validateStructure(course: Course): ContentError[] {
  const lessons = courseLessons(course);
  return [
    ...orderFaults("stage", course.stages),
    ...course.stages.flatMap((stage) => orderFaults("lesson", stage.lessons)),
    ...nameFaults(course),
    ...repeatFaults("stage", course.stages.map((stage) => ({ id: stage.id, file: stage.file, line: 0 }))),
    ...repeatFaults("lesson", lessons.map((lesson) => ({ id: lesson.id, file: lesson.file, line: 0 }))),
    ...repeatFaults("file", lessons.flatMap((lesson) => lesson.files.map((file) => ({ id: file.id, file: lesson.file, line: file.line })))),
    ...mapFaults(course),
    ...finderFaults(course),
  ];
}
