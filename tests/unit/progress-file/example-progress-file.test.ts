import { afterEach, describe, expect, it, vi } from "vitest";
import { buildExampleProgressFile } from "@/progress-file/example-progress-file";
import type { ProgressIndex } from "@/progress/progress-index";
import { COURSE } from "../../fixtures/progress-samples";
import { parse } from "./file-samples";

const realTimeZone = process.env.TZ;

afterEach(() => {
  vi.unstubAllGlobals();
  if (realTimeZone === undefined) delete process.env.TZ;
  else process.env.TZ = realTimeZone;
});

describe("buildExampleProgressFile", () => {
  it("writes a file the course reads back, with the first lesson, its first step and its first criterion", async () => {
    const example = await buildExampleProgressFile(COURSE, "1.2.3");
    expect(example.fileName).toBe("fsad-progress-2026-12-31.md");
    expect(example.text).toContain("appVersion: 1.2.3");
    expect(example.text).toContain("exportedAt: 2026-12-31T18:04:05.000Z");
    const parsed = await parse(example.text);
    if (!parsed.ok) throw new Error(parsed.error.code);
    expect(parsed.state).toEqual({
      formatVersion: 1,
      courseId: "test-course",
      courseVersion: "1.0.0",
      completedLessons: ["m1"],
      doneSteps: ["m1-s1"],
      metCriteria: ["m1-c1"],
    });
  });

  it("writes the same file on every build", async () => {
    expect(await buildExampleProgressFile(COURSE, "1.2.3")).toEqual(await buildExampleProgressFile(COURSE, "1.2.3"));
  });

  it("stays short enough to read on the page", async () => {
    expect((await buildExampleProgressFile(COURSE, "1.2.3")).text.split("\n").length).toBeLessThan(40);
  });

  it("leaves a section empty when the first lesson has no step or no criterion", async () => {
    const bare: ProgressIndex = { ...COURSE, lessons: [{ id: "intro", stageId: "build", stepIds: [], criterionIds: [] }] };
    const example = await buildExampleProgressFile(bare, "1.2.3");
    expect(example.text).toContain("## Completed lessons\n\n- intro\n\n## Steps done\n\n## Criteria met\n");
  });

  it("names the file by the UTC date in every time zone", async () => {
    // At 18:04 UTC the local date is the day after in Kiritimati (UTC+14) and the same day in Pago Pago (UTC-11).
    for (const timeZone of ["Pacific/Kiritimati", "Pacific/Pago_Pago", "UTC"]) {
      process.env.TZ = timeZone;
      expect(new Date(2026, 0, 1).getTimezoneOffset(), timeZone).toBe({ "Pacific/Kiritimati": -840, "Pacific/Pago_Pago": 660, UTC: 0 }[timeZone]);
      vi.resetModules();
      const fresh = await import("@/progress-file/example-progress-file");
      expect((await fresh.buildExampleProgressFile(COURSE, "1.2.3")).fileName, timeZone).toBe("fsad-progress-2026-12-31.md");
    }
  });

  it("fails the build when there is no SHA-256", async () => {
    vi.stubGlobal("crypto", {});
    await expect(buildExampleProgressFile(COURSE, "1.2.3")).rejects.toThrow(/needs SHA-256 from Web Crypto/);
  });

  it("fails the build when the example does not read back", async () => {
    await expect(buildExampleProgressFile(COURSE, "not-a-version")).rejects.toThrow(/doesn't read back: BAD_HEADER$/);
  });

  it("fails the build when the course has no lesson to show", async () => {
    await expect(buildExampleProgressFile({ ...COURSE, lessons: [] }, "1.2.3")).rejects.toThrow(/needs a course with a lesson/);
  });
});
