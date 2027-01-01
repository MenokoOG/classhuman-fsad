import { ContentError } from "./content-errors.ts";
import { courseLessons, lessonSteps } from "./walk-course.ts";
import type { Course, Lesson, Step } from "./types.ts";

const BREAK_TITLE = "Break it on purpose";

/** Rule V5: exactly 1 steps block with 1 or more steps, and at most 1 criteria block. */
function blockCountFaults(lesson: Lesson): ContentError[] {
  const errors: ContentError[] = [];
  const steps = lesson.steps.filter((block) => block.kind === "steps");
  const criteria = lesson.steps.filter((block) => block.kind === "criteria");
  if (steps.length !== 1) errors.push(new ContentError(lesson.file, steps[1]?.line ?? 0, "V5", `a lesson has exactly 1 :::steps block; this one has ${steps.length}`));
  for (const block of steps) {
    if (block.steps.length === 0) errors.push(new ContentError(lesson.file, block.line, "V5", "the :::steps block has no step"));
  }
  const extra = criteria[1];
  if (extra) errors.push(new ContentError(lesson.file, extra.line, "V5", `a lesson has at most 1 :::criteria block; this one has ${criteria.length}`));
  return errors;
}

/** Rules V6 and V7 for 1 step. That `Fix: ` is the step's last line is grammar: the parser closes the step on it. */
function stepFaults(file: string, step: Step): ContentError[] {
  const fault = (rule: string, detail: string): ContentError => new ContentError(file, step.line, rule, detail);
  const errors: ContentError[] = [];
  const checks = step.items.filter((item) => item.kind === "check").length;
  if (step.title === "") errors.push(fault("V6", "the step has no title"));
  if (checks !== 1) errors.push(fault("V6", `a step has exactly 1 "Check: " line; this one has ${checks}`));
  if (step.fix.length === 0) errors.push(fault("V6", 'the step has no "Fix: " text'));
  if (step.breakIt && step.title !== BREAK_TITLE) errors.push(fault("V7", `a "Break: " step's title is "${BREAK_TITLE}"`));
  if (!step.breakIt && step.title === BREAK_TITLE) errors.push(fault("V7", `a step titled "${BREAK_TITLE}" is written "Break: "`));
  return errors;
}

/** Rules V8 and V9: each `File: ` line names a file fence of the lesson, and each fence is named exactly once. */
function fileRefFaults(lesson: Lesson): ContentError[] {
  const refs = lessonSteps(lesson).flatMap((step) => step.items.filter((item) => item.kind === "file-ref"));
  const ids = new Set(lesson.files.map((file) => file.id));
  const errors = refs.filter((ref) => !ids.has(ref.fileId)).map((ref) => new ContentError(lesson.file, ref.line, "V8", `"File: ${ref.fileId}" names no file fence in this lesson`));
  for (const file of lesson.files) {
    const times = refs.filter((ref) => ref.fileId === file.id).length;
    if (times !== 1) errors.push(new ContentError(lesson.file, file.line, "V9", `file "${file.id}" is named by ${times} "File: " lines in its lesson; it needs exactly 1`));
  }
  return errors;
}

/** The rules about a lesson's steps column: V5 to V9. */
export function validateLessons(course: Course): ContentError[] {
  return courseLessons(course).flatMap((lesson) => [
    ...blockCountFaults(lesson),
    ...lessonSteps(lesson).flatMap((step) => stepFaults(lesson.file, step)),
    ...fileRefFaults(lesson),
  ]);
}
