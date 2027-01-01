import { describe, expect, it } from "vitest";
import { findUnknownItems, keepKnownItems, knownItems } from "@/progress/find-unknown-items";
import { COURSE, EMPTY, TYPICAL, WITH_UNKNOWN } from "../../fixtures/progress-samples";

describe("knownItems", () => {
  it("lists the ids the course has, by list", () => {
    const known = knownItems(COURSE);
    expect([...known.completedLessons]).toEqual(["m1", "m2", "cap"]);
    expect([...known.doneSteps]).toEqual(["m1-s1", "m1-s2", "m2-s1"]);
    expect([...known.metCriteria]).toEqual(["m1-c1", "cap-c1", "cap-c2"]);
  });
});

describe("findUnknownItems", () => {
  it("finds nothing in a state the course fully knows", () => {
    expect(findUnknownItems(EMPTY, COURSE)).toEqual([]);
    expect(findUnknownItems(TYPICAL, COURSE)).toEqual([]);
  });

  it("lists unknown ids from all 3 lists, sorted, each once", () => {
    expect(findUnknownItems(WITH_UNKNOWN, COURSE)).toEqual(["m1", "m1-s9", "old-s1", "z-gone"]);
  });

  it("checks each id against its own list, so a step id is unknown as a lesson", () => {
    expect(findUnknownItems({ ...EMPTY, completedLessons: ["m1-s1"] }, COURSE)).toEqual(["m1-s1"]);
    expect(findUnknownItems({ ...EMPTY, doneSteps: ["m1-c1"] }, COURSE)).toEqual(["m1-c1"]);
    expect(findUnknownItems({ ...EMPTY, metCriteria: ["m1-s1"] }, COURSE)).toEqual(["m1-s1"]);
  });
});

describe("keepKnownItems", () => {
  it("drops the ids the course does not have and keeps the rest in order", () => {
    expect(keepKnownItems(WITH_UNKNOWN, COURSE)).toEqual(TYPICAL);
    expect(findUnknownItems(keepKnownItems(WITH_UNKNOWN, COURSE), COURSE)).toEqual([]);
  });

  it("leaves a fully known state equal and the input untouched", () => {
    const before = JSON.stringify(WITH_UNKNOWN);
    expect(keepKnownItems(TYPICAL, COURSE)).toEqual(TYPICAL);
    keepKnownItems(WITH_UNKNOWN, COURSE);
    expect(JSON.stringify(WITH_UNKNOWN)).toBe(before);
  });
});
