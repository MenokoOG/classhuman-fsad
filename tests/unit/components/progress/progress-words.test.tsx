import { describe, expect, it } from "vitest";
import { progressWords } from "@/components/progress/progress-words";
import { COURSE, EMPTY, TYPICAL, WITH_UNKNOWN } from "../../../fixtures/progress-samples";

describe("progressWords", () => {
  it("names the 3 counts in plain words, singular and plural", () => {
    expect(progressWords(EMPTY, COURSE)).toBe("0 lessons done, 0 steps done and 0 criteria met");
    expect(progressWords(TYPICAL, COURSE)).toBe("2 lessons done, 2 steps done and 1 criterion met");
    expect(progressWords({ ...EMPTY, completedLessons: ["m1"], doneSteps: ["m1-s1"] }, COURSE)).toBe("1 lesson done, 1 step done and 0 criteria met");
  });

  it("adds the ids the course doesn't have as their own count", () => {
    expect(progressWords(WITH_UNKNOWN, COURSE)).toBe("2 lessons done, 2 steps done, 1 criterion met and 4 items this course no longer has");
    expect(progressWords({ ...EMPTY, doneSteps: ["old-s1"] }, COURSE)).toBe("0 lessons done, 0 steps done, 0 criteria met and 1 item this course no longer has");
  });
});
