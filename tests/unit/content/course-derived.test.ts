import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/content/content-errors";
import { courseCounts } from "@/content/course-counts";
import { courseIndex } from "@/content/course-index";
import { flightMap } from "@/content/flight-map";
import { lessonNeighbors } from "@/content/lesson-neighbors";
import { toProgressIndex } from "@/content/to-progress-index";
import type { Course } from "@/content/types";
import { courseLessons, lessonSteps, placedBlocks } from "@/content/walk-course";
import { countLessonBoxes, countStageLessons } from "@/progress/count-progress";
import { findUnknownItems } from "@/progress/find-unknown-items";
import { smallCourse } from "../../fixtures/course/small-course";

const course = smallCourse() as Course;

/** Run `run` and return the `NotFoundError` it throws. */
function notFound(run: () => unknown): NotFoundError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(NotFoundError);
    return error as NotFoundError;
  }
  throw new Error("expected a NotFoundError, and nothing was thrown");
}

describe("courseCounts", () => {
  it("counts the 8 things the course.md header states", () => {
    expect(courseCounts(course)).toEqual({ stages: 2, lessons: 3, steps: 5, breakSteps: 1, criteria: 2, reveals: 2, files: 4, notTested: 1 });
    expect(courseCounts(course)).toEqual(course.expected);
  });

  it("counts a reveal inside a step and a Not tested row on a page", () => {
    const more = smallCourse();
    more.pages.tested.blocks.push({ kind: "facts", line: 9, rows: [{ term: "Not tested", kind: "not-tested", text: [] }, { term: "Build", kind: "build", text: [] }] });
    expect(courseCounts(more as Course)).toMatchObject({ reveals: 2, notTested: 2 });
    expect(placedBlocks(course).filter((placed) => placed.block.kind === "reveal").map((placed) => placed.block.line)).toEqual([44, 81]);
  });
});

describe("walk-course", () => {
  it("lists lessons and steps in course order", () => {
    expect(courseLessons(course).map((lesson) => lesson.id)).toEqual(["setup", "m1", "t0"]);
    expect(courseLessons(course).flatMap(lessonSteps).map((step) => step.id)).toEqual(["setup-s1", "setup-s2", "m1-s1", "m1-s2", "t0-s1"]);
  });

  it("finds nested blocks: a note's command and the blocks inside a step", () => {
    const setup = placedBlocks(course).filter((placed) => placed.lesson?.id === "setup");
    expect(setup.filter((placed) => placed.block.kind === "command").map((placed) => placed.block.line)).toEqual([39, 67]);
    expect(placedBlocks(course).filter((placed) => placed.lesson === null).map((placed) => placed.file)).toContain("content/pages/exam-maps.md");
  });
});

describe("courseIndex", () => {
  const index = courseIndex(course);

  it("looks up a stage, a lesson and a reference file by id", () => {
    expect(index.getStage("raise-the-second-nest").order).toBe(2);
    expect(index.getLesson("m1").title).toBe("First module");
    expect(index.getFile("f-m1-1")).toMatchObject({ path: "pyproject.toml", label: "pyproject.toml (add at the end)", append: true });
  });

  it.each([
    ["stage", () => index.getStage("m1")],
    ["lesson", () => index.getLesson("f-m1-1")],
    ["file", () => index.getFile("setup")],
  ] as const)("throws NotFoundError for an unknown %s", (kind, run) => {
    const error = notFound(run);
    expect(error.kind).toBe(kind);
    expect(error.message).toMatch(new RegExp(`^No ${kind} with id "`));
  });
});

describe("toProgressIndex", () => {
  it("lists every lesson with its step and criterion ids, and no lesson text", () => {
    expect(toProgressIndex(course)).toEqual({
      id: "fsad",
      version: "1.0.0",
      lessons: [
        { id: "setup", stageId: "wake-the-rookery", stepIds: ["setup-s1", "setup-s2"], criterionIds: ["setup-c1"] },
        { id: "m1", stageId: "wake-the-rookery", stepIds: ["m1-s1", "m1-s2"], criterionIds: ["m1-c1"] },
        { id: "t0", stageId: "raise-the-second-nest", stepIds: ["t0-s1"], criterionIds: [] },
      ],
    });
  });

  it("gives the progress units an index they can count with", () => {
    const state = { formatVersion: 1 as const, courseId: "fsad", courseVersion: "1.0.0", completedLessons: ["t0"], doneSteps: ["setup-s1"], metCriteria: ["m1-c1"] };
    const index = toProgressIndex(course);
    expect(countLessonBoxes(state, index, "setup")).toEqual({ done: 1, total: 3 });
    expect(countStageLessons(state, index, "raise-the-second-nest")).toEqual({ done: 1, total: 1 });
    expect(findUnknownItems(state, index)).toEqual([]);
  });
});

describe("lessonNeighbors", () => {
  it("gives no previous lesson at the start and no next lesson at the end", () => {
    expect(lessonNeighbors(course, "setup")).toMatchObject({ previous: null, next: { id: "m1" } });
    expect(lessonNeighbors(course, "t0")).toMatchObject({ previous: { id: "m1" }, next: null });
  });

  it("crosses a stage border", () => {
    const { previous, next } = lessonNeighbors(course, "m1");
    expect([previous?.id, previous?.stageId]).toEqual(["setup", "wake-the-rookery"]);
    expect([next?.id, next?.stageId]).toEqual(["t0", "raise-the-second-nest"]);
  });

  it("throws NotFoundError for a lesson the course doesn't have", () => {
    expect(notFound(() => lessonNeighbors(course, "m9"))).toMatchObject({ kind: "lesson", id: "m9" });
  });
});

describe("flightMap", () => {
  it("gives 1 row per map row, with its stages' lessons as stops", () => {
    expect(flightMap(course)).toEqual([
      {
        title: "Python core",
        stops: [
          { lessonId: "setup", badge: "0", badgeSmall: false, short: "Setup", stageId: "wake-the-rookery" },
          { lessonId: "m1", badge: "1", badgeSmall: true, short: "Module", stageId: "wake-the-rookery" },
        ],
      },
      { title: "TypeScript", stops: [{ lessonId: "t0", badge: "B0", badgeSmall: false, short: "TS setup", stageId: "raise-the-second-nest" }] },
    ]);
  });

  it("puts 2 stages on 1 row in the order the row names them", () => {
    const joined = smallCourse();
    joined.mapRows = [{ title: "All", stageIds: ["raise-the-second-nest", "wake-the-rookery"] }];
    expect(flightMap(joined as Course).map((row) => row.stops.map((stop) => stop.lessonId))).toEqual([["t0", "setup", "m1"]]);
  });

  it("throws NotFoundError when a row names a stage the course doesn't have", () => {
    const broken = smallCourse();
    broken.mapRows = [{ title: "Gone", stageIds: ["moon-base"] }];
    expect(notFound(() => flightMap(broken as Course))).toMatchObject({ kind: "stage", id: "moon-base" });
  });
});
