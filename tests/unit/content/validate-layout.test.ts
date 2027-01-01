import { describe, expect, it } from "vitest";
import { validateLayout } from "@/content/validate-layout";
import { smallCourseFiles } from "../../fixtures/course/small-course-files";

const STAGE = "content/stages/01-wake-the-rookery/";

/** Every folder above a file, below `content/`, with a trailing slash. */
function foldersOf(files: readonly string[]): string[] {
  const folders = new Set<string>();
  for (const file of files) {
    const parts = file.split("/").slice(0, -1);
    for (let depth = 2; depth <= parts.length; depth += 1) folders.add(`${parts.slice(0, depth).join("/")}/`);
  }
  return [...folders];
}

/** The small course's listing: its files, less `without`, plus `extra`, and every folder those sit in. */
function listing(extra: readonly string[] = [], without: readonly string[] = []): string[] {
  const files = [...Object.keys(smallCourseFiles()).filter((file) => !without.includes(file)), ...extra.filter((path) => !path.endsWith("/"))];
  return [...files, ...foldersOf(files), ...extra.filter((path) => path.endsWith("/"))];
}

const found = (paths: readonly string[]) => validateLayout(paths).map((error) => `${error.field} ${error.file}`);

describe("validateLayout", () => {
  it("passes the small course", () => {
    expect(validateLayout(listing())).toEqual([]);
  });

  it.each([
    ["a file at the top", "content/notes.txt"],
    ["a page that isn't one of the 7", "content/pages/extra.md"],
    ["a folder under pages", "content/pages/drafts/"],
    ["a lesson file that isn't a slug", `${STAGE}lessons/Bad_Name.md`],
    ["a lesson file that isn't .md", `${STAGE}lessons/m2.txt`],
    ["a folder under lessons", `${STAGE}lessons/old/`],
    ["a file beside stage.md", `${STAGE}notes.md`],
    ["a file right under stages", "content/stages/readme.md"],
  ])("V1: rejects %s", (_name, path) => {
    expect(found(listing([path]))).toEqual([`V1 ${path}`]);
  });

  it("V1: rejects a quizzes folder once, not once per file in it", () => {
    const errors = validateLayout(listing([`${STAGE}quizzes/m1.md`, `${STAGE}quizzes/m2.md`]));
    expect(errors.map((error) => error.message)).toEqual([`${STAGE}quizzes/: V1: this folder isn't part of the content layout; remove it`]);
    expect(errors[0]?.line).toBe(0);
  });

  it("V1: rejects a folder once when the listing holds only its files", () => {
    expect(validateLayout(["content/pages/drafts/a.md", "content/pages/drafts/b.md", ...listing()]).map((error) => error.file)).toEqual(["content/pages/drafts/"]);
  });

  it("V1: rejects a stage folder whose name isn't NN-slug", () => {
    expect(found(listing(["content/stages/1-bad/stage.md", "content/stages/1-bad/lessons/x.md"]))).toEqual(["V1 content/stages/1-bad/"]);
  });

  it.each([
    ["course.md", "content/course.md"],
    ["a page file", "content/pages/tested.md"],
    ["a stage.md", `${STAGE}stage.md`],
  ])("V29: reports a missing %s", (_name, path) => {
    expect(found(listing([], [path]))).toEqual([`V29 ${path}`]);
  });

  it("V29: reports a stage folder with no lesson file", () => {
    const stage = "content/stages/02-raise-the-second-nest/";
    expect(found(listing([`${stage}lessons/`], [`${stage}lessons/t0.md`]))).toEqual([`V29 ${stage}lessons/`]);
  });

  it("V29: reports a course with no stage folder, and never throws on an empty listing", () => {
    const errors = validateLayout([]);
    expect(errors.map((error) => error.field)).toEqual(Array.from({ length: 9 }, () => "V29"));
    expect(errors.map((error) => error.file)).toContain("content/stages/");
    expect(errors.map((error) => error.file)).toContain("content/course.md");
  });

  it("reports every fault in one run, in path order", () => {
    expect(found(listing(["content/zzz.txt", "content/pages/extra.md"], ["content/course.md"]))).toEqual([
      "V29 content/course.md",
      "V1 content/pages/extra.md",
      "V1 content/zzz.txt",
    ]);
  });
});
