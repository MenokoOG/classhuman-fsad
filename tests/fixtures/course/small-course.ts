import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { assembleCourse } from "@/content/assemble-course";
import { readSourceFile } from "@/content/source-file";
import type { Block, Course, SourceFile } from "@/content/types";
import { smallCourseFiles } from "./small-course-files";

/** A deep copy of a type with every `readonly` taken off, so a test can break 1 thing in a parsed course. */
export type Draft<T> = T extends readonly (infer Item)[] ? Draft<Item>[] : T extends object ? { -readonly [Key in keyof T]: Draft<T[Key]> } : T;
export type DraftLesson = Draft<Course>["stages"][number]["lessons"][number];

export const APP_VERSION = "1.0.0";

/** The small course's files as `SourceFile`s. */
export function smallSources(files: Record<string, string> = smallCourseFiles()): SourceFile[] {
  return Object.entries(files).map(([file, text]) => readSourceFile(file, text));
}

/** The small course, parsed fresh, as a value a test may change. */
export function smallCourse(files: Record<string, string> = smallCourseFiles()): Draft<Course> {
  const { course, errors } = assembleCourse(smallSources(files));
  if (!course) throw new Error(`the small course doesn't parse:\n${errors.map((error) => error.message).join("\n")}`);
  return course as Draft<Course>;
}

/** The lesson with this id. */
export function lessonOf(course: Draft<Course>, id: string): DraftLesson {
  const found = course.stages.flatMap((stage) => stage.lessons).find((lesson) => lesson.id === id);
  if (!found) throw new Error(`the small course has no lesson ${id}`);
  return found;
}

/** The first block of `kind` in a list of blocks. */
export function blockOf<Kind extends Block["kind"]>(blocks: Draft<Block>[], kind: Kind): Extract<Draft<Block>, { kind: Kind }> {
  const found = blocks.find((block) => block.kind === kind);
  if (!found) throw new Error(`no ${kind} block here`);
  return found as Extract<Draft<Block>, { kind: Kind }>;
}

/** Write content files and a package.json into a new temp folder, and return the folder: a repo root for `loadCourse`. */
export function writeRoot(files: Record<string, string | Uint8Array> = smallCourseFiles(), packageJson: string | null = JSON.stringify({ version: APP_VERSION })): string {
  const root = mkdtempSync(join(tmpdir(), "fsad-content-"));
  if (packageJson !== null) writeFileSync(join(root, "package.json"), packageJson);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
  return root;
}
