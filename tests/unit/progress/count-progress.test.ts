import { describe, expect, it } from "vitest";
import { countCourseLessons, countLessonBoxes, countLists, countStageLessons } from "@/progress/count-progress";
import { COURSE, EMPTY, TYPICAL, WITH_UNKNOWN } from "../../fixtures/progress-samples";

describe("countCourseLessons", () => {
  it("counts done lessons of all lessons", () => {
    expect(countCourseLessons(EMPTY, COURSE)).toEqual({ done: 0, total: 3 });
    expect(countCourseLessons(TYPICAL, COURSE)).toEqual({ done: 2, total: 3 });
  });

  it("ignores ids the course does not have", () => {
    expect(countCourseLessons(WITH_UNKNOWN, COURSE)).toEqual({ done: 2, total: 3 });
  });
});

describe("countStageLessons", () => {
  it("counts done lessons of one stage", () => {
    expect(countStageLessons(TYPICAL, COURSE, "build")).toEqual({ done: 1, total: 2 });
    expect(countStageLessons(TYPICAL, COURSE, "ship")).toEqual({ done: 1, total: 1 });
    expect(countStageLessons(EMPTY, COURSE, "ship")).toEqual({ done: 0, total: 1 });
  });

  it("gives 0 of 0 for a stage the course does not have", () => {
    expect(countStageLessons(TYPICAL, COURSE, "gone")).toEqual({ done: 0, total: 0 });
  });
});

describe("countLessonBoxes", () => {
  it("counts ticked steps plus criteria of one lesson, and not the lesson's own box", () => {
    expect(countLessonBoxes(TYPICAL, COURSE, "m1")).toEqual({ done: 1, total: 3 });
    expect(countLessonBoxes(TYPICAL, COURSE, "m2")).toEqual({ done: 1, total: 1 });
    expect(countLessonBoxes(TYPICAL, COURSE, "cap")).toEqual({ done: 1, total: 2 });
    expect(countLessonBoxes(EMPTY, COURSE, "m1")).toEqual({ done: 0, total: 3 });
  });

  it("ignores unknown ids and an id saved in the wrong list", () => {
    expect(countLessonBoxes(WITH_UNKNOWN, COURSE, "m1")).toEqual({ done: 1, total: 3 });
    expect(countLessonBoxes({ ...EMPTY, doneSteps: ["m1-c1"], metCriteria: ["m1-s1"] }, COURSE, "m1")).toEqual({ done: 0, total: 3 });
  });

  it("gives 0 of 0 for a lesson the course does not have", () => {
    expect(countLessonBoxes(TYPICAL, COURSE, "gone")).toEqual({ done: 0, total: 0 });
  });
});

describe("countLists", () => {
  it("counts each of the 3 lists against the course", () => {
    expect(countLists(EMPTY, COURSE)).toEqual({
      completedLessons: { done: 0, total: 3 },
      doneSteps: { done: 0, total: 3 },
      metCriteria: { done: 0, total: 3 },
    });
    expect(countLists(TYPICAL, COURSE)).toEqual({
      completedLessons: { done: 2, total: 3 },
      doneSteps: { done: 2, total: 3 },
      metCriteria: { done: 1, total: 3 },
    });
  });

  it("ignores ids the course does not have", () => {
    expect(countLists(WITH_UNKNOWN, COURSE)).toEqual(countLists(TYPICAL, COURSE));
  });
});
