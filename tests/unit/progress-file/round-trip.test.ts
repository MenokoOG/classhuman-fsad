import { describe, expect, it } from "vitest";
import { parseProgressFile } from "@/progress-file/parse-progress";
import { MAX_FILE_BYTES } from "@/progress-file/progress-file-format";
import { progressFileName, serializeProgress } from "@/progress-file/serialize-progress";
import type { ProgressIndex } from "@/progress/progress-index";
import type { ProgressState } from "@/progress/progress-types";
import { bytes, EMPTY, hash, TYPICAL } from "../../fixtures/progress-samples";
import { fileFor, parse, serializeOptions } from "./file-samples";

const roundTrip = async (state: ProgressState) => parse(await fileFor(state));

describe("progress file round trip", () => {
  it("returns an equal state for an empty state", async () => {
    expect(await roundTrip(EMPTY)).toEqual({ ok: true, state: EMPTY, exportedAt: "2026-12-31T18:04:05.000Z", appVersion: "0.1.0" });
  });

  it("returns an equal state for a typical state", async () => {
    const result = await roundTrip(TYPICAL);
    expect(result.ok && result.state).toEqual(TYPICAL);
  });

  it("returns an equal state when only 1 of the 3 lists holds anything", async () => {
    for (const state of [
      { ...EMPTY, completedLessons: ["m2"] },
      { ...EMPTY, doneSteps: ["m1-s2"] },
      { ...EMPTY, metCriteria: ["cap-c1", "m1-c1"] },
    ]) {
      const result = await roundTrip(state);
      expect(result.ok && result.state).toEqual(state);
    }
  });

  it("returns an equal state with every box of a 65-lesson course ticked, well under the size cap", async () => {
    const numbers = (count: number): number[] => Array.from({ length: count }, (_, position) => position + 1);
    const course: ProgressIndex = {
      id: "big-course",
      version: "1.0.0",
      lessons: numbers(65).map((lesson) => ({
        id: `lesson-${lesson}`,
        stageId: "build",
        stepIds: numbers(5).map((step) => `lesson-${lesson}-s${step}`),
        criterionIds: numbers(3).map((criterion) => `lesson-${lesson}-c${criterion}`),
      })),
    };
    const state: ProgressState = {
      formatVersion: 1,
      courseId: course.id,
      courseVersion: course.version,
      completedLessons: course.lessons.map((lesson) => lesson.id).sort(),
      doneSteps: course.lessons.flatMap((lesson) => lesson.stepIds).sort(),
      metCriteria: course.lessons.flatMap((lesson) => lesson.criterionIds).sort(),
    };
    const text = await fileFor(state);
    expect(bytes(text).byteLength).toBeLessThan(MAX_FILE_BYTES / 20);
    const result = await parseProgressFile(bytes(text), { hash, course });
    expect(result.ok && result.state).toEqual(state);
  });

  it("writes the documented layout", async () => {
    expect((await fileFor(TYPICAL)).split("\n")).toEqual([
      "---",
      "format: fsad-progress",
      "formatVersion: 1",
      "courseId: test-course",
      "courseVersion: 1.0.0",
      "appVersion: 0.1.0",
      "exportedAt: 2026-12-31T18:04:05.000Z",
      expect.stringMatching(/^checksum: sha256:[0-9a-f]{64}$/),
      "---",
      "",
      "# classHuman AI FSAD progress",
      "",
      "> Your progress in the classHuman AI FSAD course.",
      "> To use it, open the Progress page of the course and choose this file.",
      "> A file that was edited by hand is rejected.",
      "",
      "## Completed lessons",
      "",
      "- cap",
      "- m1",
      "",
      "## Steps done",
      "",
      "- m1-s1",
      "- m2-s1",
      "",
      "## Criteria met",
      "",
      "- cap-c2",
      "",
    ]);
  });

  it("writes all 3 headings for an empty state", async () => {
    const body = (await fileFor(EMPTY)).split("\n").slice(16);
    expect(body).toEqual(["## Completed lessons", "", "## Steps done", "", "## Criteria met", ""]);
  });

  it("sorts each list by code unit and writes bare ids, with no lesson title", async () => {
    const text = await fileFor({ ...EMPTY, completedLessons: ["m2", "cap", "m1"], doneSteps: ["m2-s1", "m1-s2", "m1-s1"] });
    expect(text).toContain("- cap\n- m1\n- m2\n");
    expect(text).toContain("- m1-s1\n- m1-s2\n- m2-s1\n");
    expect(text).not.toMatch(/^- [^\n]*:/m);
  });

  it("covers the 6 state fields with the checksum, and not the app version or the export time", async () => {
    const checksumOf = (text: string): string | undefined => /^checksum: (.+)$/m.exec(text)?.[1];
    const base = checksumOf(await fileFor(TYPICAL));
    const later = await serializeProgress(TYPICAL, { ...serializeOptions, appVersion: "7.0.0", exportedAt: new Date("2027-01-02T03:04:05.006Z") });
    expect(checksumOf(later)).toBe(base);
    expect(checksumOf(await fileFor({ ...TYPICAL, courseVersion: "1.0.1" }))).not.toBe(base);
    expect(checksumOf(await fileFor({ ...TYPICAL, metCriteria: [] }))).not.toBe(base);
  });

  it("accepts Windows line endings, extra blank lines, another note and another order", async () => {
    const edited = (await fileFor(TYPICAL))
      .replace("- cap\n- m1", "- m1\n\n\n- cap")
      .replace("- m1-s1\n- m2-s1", "- m2-s1\n- m1-s1")
      .replace("> A file that was edited by hand is rejected.", "> A fourth line for people.\n> And a fifth.")
      .replaceAll("\n", "\r\n");
    const result = await parse(edited);
    expect(result.ok && result.state).toEqual(TYPICAL);
  });

  it("accepts a file with no note lines and no final newline", async () => {
    const bare = (await fileFor(TYPICAL)).replace(/^> .*\n/gm, "").trimEnd();
    const result = await parse(bare);
    expect(result.ok && result.state).toEqual(TYPICAL);
  });

  it("accepts a file from an older course version when every id is still known", async () => {
    const older = await roundTrip({ ...TYPICAL, courseVersion: "0.9.0" });
    expect(older.ok && older.state.courseVersion).toBe("0.9.0");
  });

  it("names the file by the local date", () => {
    expect(progressFileName(new Date(2026, 0, 5, 23, 59))).toBe("fsad-progress-2026-01-05.md");
    expect(progressFileName(new Date(2026, 11, 31))).toBe("fsad-progress-2026-12-31.md");
  });
});
