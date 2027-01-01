import { webCryptoSha256 } from "@/lib/sha256";
import type { ProgressIndex } from "@/progress/progress-index";
import type { ProgressState } from "@/progress/progress-types";

const sha256 = webCryptoSha256();
if (!sha256) throw new Error("tests need Web Crypto");
export const hash = sha256;

/**
 * A small course. Stage "build" has lesson m1 (2 steps, 1 criterion) and
 * lesson m2 (1 step, no criteria). Stage "ship" has lesson cap (no steps,
 * 2 criteria). That is 3 lessons, 3 steps and 3 criteria.
 */
export const COURSE: ProgressIndex = {
  id: "test-course",
  version: "1.0.0",
  lessons: [
    { id: "m1", stageId: "build", stepIds: ["m1-s1", "m1-s2"], criterionIds: ["m1-c1"] },
    { id: "m2", stageId: "build", stepIds: ["m2-s1"], criterionIds: [] },
    { id: "cap", stageId: "ship", stepIds: [], criterionIds: ["cap-c1", "cap-c2"] },
  ],
};

export const EMPTY: ProgressState = {
  formatVersion: 1,
  courseId: "test-course",
  courseVersion: "1.0.0",
  completedLessons: [],
  doneSteps: [],
  metCriteria: [],
};

/** Every id is one COURSE has. Lesson m1 is done while 1 of its steps is not: the 3 kinds of box are independent. */
export const TYPICAL: ProgressState = {
  ...EMPTY,
  completedLessons: ["cap", "m1"],
  doneSteps: ["m1-s1", "m2-s1"],
  metCriteria: ["cap-c2"],
};

/** TYPICAL plus 4 ids COURSE does not have, 1 of them in 2 lists. Valid in shape. */
export const WITH_UNKNOWN: ProgressState = {
  ...EMPTY,
  completedLessons: ["cap", "m1", "z-gone"],
  doneSteps: ["m1-s1", "m1-s9", "m2-s1", "old-s1"],
  metCriteria: ["cap-c2", "m1", "old-s1"],
};

export const EXPORTED_AT = new Date("2026-12-31T18:04:05.000Z");

export const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
