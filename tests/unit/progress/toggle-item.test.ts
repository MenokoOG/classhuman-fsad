import { describe, expect, it } from "vitest";
import { toggleItem } from "@/progress/toggle-item";
import { MAX_LIST_ITEMS } from "@/progress/validate-progress-state";
import { EMPTY, TYPICAL } from "../../fixtures/progress-samples";

describe("toggleItem", () => {
  it("ticks a box in its own list and keeps the list sorted", () => {
    const next = toggleItem(TYPICAL, "doneSteps", "m1-s2", true);
    expect(next).toEqual({ ...TYPICAL, doneSteps: ["m1-s1", "m1-s2", "m2-s1"] });
    expect(toggleItem(EMPTY, "completedLessons", "m1", true).completedLessons).toEqual(["m1"]);
    expect(toggleItem(TYPICAL, "metCriteria", "cap-c1", true).metCriteria).toEqual(["cap-c1", "cap-c2"]);
  });

  it("unticks a box", () => {
    expect(toggleItem(TYPICAL, "completedLessons", "cap", false)).toEqual({ ...TYPICAL, completedLessons: ["m1"] });
  });

  it("hands back the same state when nothing changes", () => {
    expect(toggleItem(TYPICAL, "doneSteps", "m1-s1", true)).toBe(TYPICAL);
    expect(toggleItem(TYPICAL, "doneSteps", "m1-s2", false)).toBe(TYPICAL);
    expect(toggleItem(TYPICAL, "doneSteps", "Not An Id", false)).toBe(TYPICAL);
  });

  it("never changes the state it was given", () => {
    const before = JSON.stringify(TYPICAL);
    toggleItem(TYPICAL, "doneSteps", "m1-s2", true);
    toggleItem(TYPICAL, "doneSteps", "m1-s1", false);
    expect(JSON.stringify(TYPICAL)).toBe(before);
  });

  it("keeps the 3 kinds of box apart", () => {
    const next = toggleItem(toggleItem(EMPTY, "doneSteps", "m1-s1", true), "doneSteps", "m1-s2", true);
    expect(next.completedLessons).toEqual([]);
    expect(next.metCriteria).toEqual([]);
  });

  it.each(["Bad Id", "", "<script>", "a".repeat(65)])("refuses to tick %j, which could not be read back", (id) => {
    expect(() => toggleItem(EMPTY, "doneSteps", id, true)).toThrow(RangeError);
  });

  it("refuses to grow a list past the limit", () => {
    const full = { ...EMPTY, doneSteps: Array.from({ length: MAX_LIST_ITEMS }, (_unused, position) => `id-${position}`) };
    expect(() => toggleItem(full, "doneSteps", "one-more", true)).toThrow(RangeError);
    expect(toggleItem(full, "doneSteps", "id-0", false).doneSteps).toHaveLength(MAX_LIST_ITEMS - 1);
  });
});
