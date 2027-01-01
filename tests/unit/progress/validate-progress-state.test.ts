import { describe, expect, it } from "vitest";
import { emptyProgress, isEmptyProgress, PROGRESS_FORMAT_VERSION, PROGRESS_LISTS, sortProgress } from "@/progress/progress-types";
import {
  ISO_TIMESTAMP,
  isCourseId,
  isIsoTimestamp,
  isItemId,
  isVersion,
  MAX_ID_LENGTH,
  MAX_LIST_ITEMS,
  MAX_VERSION_LENGTH,
  SEMVER,
  SLUG,
  validateProgressState,
} from "@/progress/validate-progress-state";
import { EMPTY, TYPICAL, WITH_UNKNOWN } from "../../fixtures/progress-samples";

const problem = (value: unknown): string => {
  const checked = validateProgressState(value);
  return checked.ok ? "ok" : checked.problem;
};
const manyIds = (count: number): string[] => Array.from({ length: count }, (_unused, position) => `id-${position}`);

describe("validateProgressState", () => {
  it("accepts an empty state, a typical one and one with ids no course has", () => {
    expect(validateProgressState(EMPTY)).toEqual({ ok: true, state: EMPTY });
    expect(validateProgressState(JSON.parse(JSON.stringify(TYPICAL)))).toEqual({ ok: true, state: TYPICAL });
    expect(validateProgressState(WITH_UNKNOWN)).toEqual({ ok: true, state: WITH_UNKNOWN });
  });

  it("returns the 3 lists sorted, as copies", () => {
    const input = { ...EMPTY, completedLessons: ["m1", "cap"], doneSteps: ["m2-s1", "m1-s1"], metCriteria: ["m1-c1", "cap-c2"] };
    const checked = validateProgressState(input);
    if (!checked.ok) throw new Error(checked.problem);
    expect(checked.state.completedLessons).toEqual(["cap", "m1"]);
    expect(checked.state.doneSteps).toEqual(["m1-s1", "m2-s1"]);
    expect(checked.state.metCriteria).toEqual(["cap-c2", "m1-c1"]);
    expect(input.completedLessons).toEqual(["m1", "cap"]);
  });

  it("accepts a list and an id at their limits", () => {
    expect(problem({ ...EMPTY, doneSteps: manyIds(MAX_LIST_ITEMS) })).toBe("ok");
    expect(problem({ ...EMPTY, metCriteria: ["a".repeat(MAX_ID_LENGTH)] })).toBe("ok");
  });

  it.each([
    ["null", null],
    ["a string", "progress"],
    ["an array", []],
    ["a class instance", new Date()],
    ["a missing key", { formatVersion: 1, courseId: "c", courseVersion: "1.0.0", completedLessons: [], doneSteps: [] }],
    ["an extra key", { ...EMPTY, labs: [] }],
    ["an array that carries the 6 keys", Object.assign([], EMPTY)],
    ["a class instance that carries the 6 keys", Object.assign(new (class Holder {})(), EMPTY)],
    ["an object with no prototype that carries the 6 keys", Object.assign(Object.create(null) as object, EMPTY)],
    ["an Outpost 9 state", { formatVersion: 1, courseId: "c", courseVersion: "1.0.0", completedLessons: [], quizResults: [] }],
  ])("rejects %s", (_name, value) => {
    expect(problem(value)).toContain("exactly the keys");
  });

  it.each([
    [{ ...EMPTY, formatVersion: 2 }, "formatVersion must be 1"],
    [{ ...EMPTY, formatVersion: "1" }, "formatVersion must be 1"],
    [{ ...EMPTY, courseId: "Bad ID" }, "courseId"],
    [{ ...EMPTY, courseId: 7 }, "courseId"],
    [{ ...EMPTY, courseVersion: "1.0" }, "courseVersion"],
    [{ ...EMPTY, courseVersion: 1 }, "courseVersion"],
    [{ ...EMPTY, completedLessons: "m1" }, "completedLessons must be a list"],
    [{ ...EMPTY, doneSteps: {} }, "doneSteps must be a list"],
    [{ ...EMPTY, metCriteria: null }, "metCriteria must be a list"],
    [{ ...EMPTY, completedLessons: ["m1", 7] }, "completedLessons[1]"],
    [{ ...EMPTY, doneSteps: ["<script>"] }, "doneSteps[0]"],
    [{ ...EMPTY, metCriteria: ["M1-c1"] }, "metCriteria[0]"],
    [{ ...EMPTY, metCriteria: [""] }, "metCriteria[0]"],
    [{ ...EMPTY, completedLessons: ["m1", "m1"] }, "completedLessons lists m1 twice"],
    [{ ...EMPTY, doneSteps: ["m1-s1", "m2-s1", "m1-s1"] }, "doneSteps lists m1-s1 twice"],
    [{ ...EMPTY, metCriteria: ["m1-c1", "m1-c1"] }, "metCriteria lists m1-c1 twice"],
  ])("rejects %j", (value, expected) => {
    expect(problem(value)).toContain(expected);
  });

  it("rejects a list over 2,000 items and an id over 64 characters", () => {
    expect(MAX_LIST_ITEMS).toBe(2000);
    expect(MAX_ID_LENGTH).toBe(64);
    expect(problem({ ...EMPTY, doneSteps: manyIds(MAX_LIST_ITEMS + 1) })).toContain("doneSteps has more than 2000 items");
    expect(problem({ ...EMPTY, completedLessons: ["a".repeat(MAX_ID_LENGTH + 1)] })).toContain("completedLessons[0]");
  });

  it("rejects a course id over 64 characters and a version over 32", () => {
    expect(MAX_VERSION_LENGTH).toBe(32);
    expect(problem({ ...EMPTY, courseId: "a".repeat(MAX_ID_LENGTH) })).toBe("ok");
    expect(problem({ ...EMPTY, courseId: "a".repeat(MAX_ID_LENGTH + 1) })).toBe("courseId must be a lowercase slug of at most 64 characters");
    expect(problem({ ...EMPTY, courseVersion: `1.0.${"0".repeat(MAX_VERSION_LENGTH - 4)}` })).toBe("ok");
    expect(problem({ ...EMPTY, courseVersion: `1.0.${"0".repeat(MAX_VERSION_LENGTH - 3)}` })).toBe("courseVersion must look like 1.2.3, in at most 32 characters");
    expect(problem({ ...EMPTY, courseVersion: `1.0.${"0".repeat(200_000)}` })).toContain("courseVersion");
  });

  it("never echoes a stored value that is not a slug", () => {
    expect(problem({ ...EMPTY, doneSteps: ["<img onerror=x>"] })).not.toContain("<img");
  });
});

describe("id and header patterns", () => {
  it("knows an item id", () => {
    expect(isItemId("m1-s1")).toBe(true);
    expect(isItemId("a".repeat(65))).toBe(false);
    expect(isItemId("m1--s1")).toBe(false);
    expect(isItemId(12)).toBe(false);
  });

  it("knows a course id and a version, each with its length limit", () => {
    expect(isCourseId("fsad")).toBe(true);
    expect(isCourseId("a".repeat(65))).toBe(false);
    expect(isCourseId("Fsad")).toBe(false);
    expect(isCourseId(null)).toBe(false);
    expect(isVersion("1.0.0")).toBe(true);
    expect(isVersion("10.20.30")).toBe(true);
    expect(isVersion("1.0")).toBe(false);
    expect(isVersion(`1.0.${"0".repeat(30)}`)).toBe(false);
    expect(isVersion(1)).toBe(false);
  });

  it.each([
    ["a month and a day no calendar has", "2026-99-99T99:99:99.999Z"],
    ["the 31st of February", "2026-02-31T00:00:00.000Z"],
    ["hour 24", "2026-12-31T24:00:00.000Z"],
    ["no milliseconds", "2026-12-31T18:04:05Z"],
    ["a number", 0],
  ])("refuses a timestamp that is not a real time in the form the app writes: %s", (_name, value) => {
    expect(isIsoTimestamp(value)).toBe(false);
  });

  it("accepts every timestamp the app can write", () => {
    for (const time of [0, 1_798_740_245_000, Date.UTC(2028, 1, 29, 23, 59, 59, 999), Date.UTC(9999, 11, 31)]) expect(isIsoTimestamp(new Date(time).toISOString())).toBe(true);
  });

  it("keeps the 3 patterns the progress file header uses", () => {
    expect(SLUG.test("fsad")).toBe(true);
    expect(SEMVER.test("1.0.0")).toBe(true);
    expect(SEMVER.test("1.0")).toBe(false);
    expect(ISO_TIMESTAMP.test(new Date(0).toISOString())).toBe(true);
    expect(ISO_TIMESTAMP.test("2026-12-31T18:04:05Z")).toBe(false);
  });
});

describe("progress type helpers", () => {
  it("names the 3 lists in file order", () => {
    expect(PROGRESS_FORMAT_VERSION).toBe(1);
    expect(PROGRESS_LISTS).toEqual(["completedLessons", "doneSteps", "metCriteria"]);
  });

  it("makes and knows an empty state", () => {
    expect(emptyProgress("test-course", "1.0.0")).toEqual(EMPTY);
    expect(isEmptyProgress(EMPTY)).toBe(true);
    expect(isEmptyProgress(TYPICAL)).toBe(false);
    for (const list of PROGRESS_LISTS) expect(isEmptyProgress({ ...EMPTY, [list]: ["m1"] })).toBe(false);
  });

  it("sorts by code unit, so m10 comes before m9", () => {
    const sorted = sortProgress({ ...EMPTY, completedLessons: ["m9", "m10", "a"], doneSteps: ["b", "a"], metCriteria: ["z", "c10"] });
    expect(sorted.completedLessons).toEqual(["a", "m10", "m9"]);
    expect(sorted.doneSteps).toEqual(["a", "b"]);
    expect(sorted.metCriteria).toEqual(["c10", "z"]);
  });

  it("keeps a repeat when it sorts, so the validator is the one to reject it", () => {
    expect(sortProgress({ ...EMPTY, doneSteps: ["b", "a", "b"] }).doneSteps).toEqual(["a", "b", "b"]);
  });
});
