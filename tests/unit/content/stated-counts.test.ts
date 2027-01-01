import { describe, expect, it } from "vitest";
import { parseInline } from "@/content/parse-inline";
import { statedCounts } from "@/content/stated-counts";
import type { Course } from "@/content/types";
import { blockOf, lessonOf, smallCourse } from "../../fixtures/course/small-course";

/** The counts found when lesson t0's one check reads `text`. */
function stated(text: string) {
  const course = smallCourse();
  for (const lesson of course.stages.flatMap((stage) => stage.lessons)) {
    if (lesson.id !== "t0") lesson.steps = [];
  }
  for (const item of blockOf(lessonOf(course, "t0").steps, "steps").steps.flatMap((step) => step.items)) {
    if (item.kind === "check") item.text = parseInline("content/t0.md", item.line, "Check", text) as typeof item.text;
  }
  return statedCounts(course as Course).map(({ kind, passed, skipped }) => ({ kind, passed, skipped }));
}

describe("statedCounts", () => {
  it("finds the 3 phrasings in the small course, in course order", () => {
    expect(statedCounts(smallCourse() as Course)).toEqual([
      { lessonId: "setup", stepId: "setup-s1", kind: "python-suite", passed: 1, skipped: 0, line: 75 },
      { lessonId: "m1", stepId: "m1-s1", kind: "python-file", passed: 4, skipped: 0, line: 26 },
      { lessonId: "m1", stepId: "m1-s2", kind: "python-suite", passed: 5, skipped: 1, line: 32 },
      { lessonId: "t0", stepId: "t0-s1", kind: "typescript-suite", passed: 1, skipped: 0, line: 23 },
    ]);
  });

  it.each([
    ["pytest says `127 passed, 3 skipped`.", { kind: "python-suite", passed: 127, skipped: 3 }],
    ["Run it again and pytest says `34 passed`", { kind: "python-suite", passed: 34, skipped: 0 }],
    ["pytest reports `16 passed`.", { kind: "python-file", passed: 16, skipped: 0 }],
    ["The build is clean and vitest reports `34 passed`.", { kind: "typescript-suite", passed: 34, skipped: 0 }],
  ])("reads %j", (text, count) => {
    expect(stated(text)).toEqual([count]);
  });

  it.each([
    ["other wording", "The server answers `200` and pytest shows `4 passed`."],
    ["a phrase with no code right after it", "pytest says 4 passed."],
    ["a phrase with text between it and the code", "pytest says that `4 passed`."],
    ["a phrase with no space before the code", "pytest says`4 passed`."],
    ["code with other words", "pytest says `4 passed in 0.2s`."],
    ["a failed count", "pytest says `1 failed, 4 passed`."],
    ["skipped tests on a 1-file count", "pytest reports `4 passed, 1 skipped`."],
    ["skipped tests on a vitest count", "vitest reports `4 passed, 1 skipped`."],
    ["the phrase in bold", "**pytest says** `4 passed`."],
    ["the count in bold, not code", "pytest says **4 passed**."],
    ["the code before the phrase", "`4 passed` is what pytest says "],
    ["no number", "pytest says `passed`."],
  ])("skips a near miss: %s", (_name, text) => {
    expect(stated(text)).toEqual([]);
  });

  it("reads checks only, and every count when a check states 2", () => {
    expect(stated("pytest says `4 passed`, then vitest reports `2 passed`.")).toEqual([
      { kind: "python-suite", passed: 4, skipped: 0 },
      { kind: "typescript-suite", passed: 2, skipped: 0 },
    ]);
    const course = smallCourse();
    const step = blockOf(lessonOf(course, "t0").steps, "steps").steps[0];
    if (!step) throw new Error("no step");
    step.fix = [{ kind: "text", text: "pytest says " }, { kind: "code", text: "9 passed" }];
    step.items.unshift({ kind: "paragraph", text: [{ kind: "text", text: "pytest says " }, { kind: "code", text: "9 passed" }], line: 20 });
    expect(statedCounts(course as Course).filter((count) => count.passed === 9)).toEqual([]);
  });
});
