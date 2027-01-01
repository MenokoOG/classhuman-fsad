import { ContentError } from "./content-errors.ts";
import { courseCounts } from "./course-counts.ts";
import { validateBlocks } from "./validate-blocks.ts";
import { validateFiles } from "./validate-files.ts";
import { validateLessons } from "./validate-lessons.ts";
import { validateLinks } from "./validate-links.ts";
import { validateStructure } from "./validate-structure.ts";
import type { Course, CourseCounts } from "./types.ts";

export interface ValidateOptions {
  /** The `version` in package.json. The course version must equal it (rule V30). */
  readonly appVersion: string;
}

/** Rule V28: the 8 counts written in the course.md header equal what the content holds. */
function countFaults(course: Course): ContentError[] {
  const actual = courseCounts(course);
  return (Object.keys(actual) as (keyof CourseCounts)[])
    .filter((key) => course.expected[key] !== actual[key])
    .map((key) => new ContentError(course.file, 0, "V28", `the header says ${key}: ${course.expected[key]}, and the content has ${actual[key]}`));
}

/**
 * Check what needs the whole course (the last of the 4 passes): every validator
 * rule but the layout rules (V1, V29) and the text rules (V26, V27). Each
 * error's `field` is the rule id.
 *
 * @returns every fault, in file then line order. Never throws.
 */
export function validateCourse(course: Course, options: ValidateOptions): ContentError[] {
  const errors = [
    ...validateStructure(course),
    ...validateLessons(course),
    ...validateFiles(course),
    ...validateBlocks(course),
    ...validateLinks(course),
    ...countFaults(course),
  ];
  if (course.version !== options.appVersion) {
    errors.push(new ContentError(course.file, 0, "V30", `the course version is ${course.version}, and package.json says ${options.appVersion}`));
  }
  const rank = (error: ContentError): number => Number(error.field.slice(1));
  return errors.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line || rank(a) - rank(b)));
}
