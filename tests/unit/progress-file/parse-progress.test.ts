import { beforeAll, describe, expect, it } from "vitest";
import { canonicalProgressJson } from "@/progress-file/canonical-json";
import type { ProgressFileErrorCode } from "@/progress-file/progress-file-errors";
import { MAX_FILE_BYTES } from "@/progress-file/progress-file-format";
import type { ProgressState } from "@/progress/progress-types";
import { EMPTY, hash, TYPICAL, WITH_UNKNOWN } from "../../fixtures/progress-samples";
import { codeOf, errorOf, fileFor, OUTPOST9_FILE, parse } from "./file-samples";

let good = "";
beforeAll(async () => {
  good = await fileFor(TYPICAL);
});

/** The good file with its data changed and the checksum made right again, so only a later check can refuse it. */
const resealed = async (state: ProgressState, find: string, put: string): Promise<string> =>
  good.replace(find, put).replace(/sha256:[0-9a-f]{64}/, `sha256:${await hash(canonicalProgressJson(state))}`);

describe("progress file errors", () => {
  it("TOO_LARGE: over 1,048,576 bytes, judged before the bytes are read as text", async () => {
    const error = await errorOf(new Uint8Array(MAX_FILE_BYTES + 1).fill(0xff));
    expect(error.code).toBe("TOO_LARGE");
    expect(error.message).toContain("larger than 1 MB");
    expect(await codeOf(new Uint8Array(MAX_FILE_BYTES).fill(0x20))).toBe("NO_HEADER");
  });

  it("NOT_TEXT: bytes that are not UTF-8", async () => {
    const error = await errorOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0xfe]));
    expect(error.code).toBe("NOT_TEXT");
    expect(error.message).toBe("This file is not text. Choose the .md file this course gave you.");
  });

  it("NO_HEADER: no opening line, an empty file, or a file cut off inside the header", async () => {
    expect(await codeOf("# classHuman AI FSAD progress\n")).toBe("NO_HEADER");
    expect(await codeOf("")).toBe("NO_HEADER");
    expect(await codeOf("---")).toBe("NO_HEADER");
    expect(await codeOf(good.slice(0, good.indexOf("\ncourseVersion")))).toBe("NO_HEADER");
    expect(await codeOf(good.slice(0, good.indexOf("\n---", 4)))).toBe("NO_HEADER");
  });

  it("BAD_HEADER: a file cut off at a line end inside the header", async () => {
    expect(await codeOf(good.slice(0, good.indexOf("courseVersion")))).toBe("BAD_HEADER");
    expect(await codeOf(good.slice(0, good.indexOf("---", 4)))).toBe("BAD_HEADER");
  });

  it("BAD_HEADER: a key out of order, unknown, missing or with a bad value", async () => {
    const swapped = good.replace("courseId: test-course\ncourseVersion: 1.0.0", "courseVersion: 1.0.0\ncourseId: test-course");
    expect((await errorOf(swapped)).message).toBe('The header of this file is damaged. Line 4 should hold "courseId", the course ID.');
    expect(await codeOf(good.replace("appVersion: 0.1.0", "author: someone"))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("appVersion: 0.1.0\n", ""))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("courseId: test-course", "courseId: Test Course"))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("courseVersion: 1.0.0", "courseVersion: latest"))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("exportedAt: 2026-12-31T18:04:05.000Z", "exportedAt: today"))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("courseId: test-course", `courseId: ${"a".repeat(65)}`))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("courseVersion: 1.0.0", `courseVersion: 1.0.${"0".repeat(30)}`))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("appVersion: 0.1.0", `appVersion: 0.1.${"0".repeat(200_000)}`))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace(/checksum: sha256:[0-9a-f]{4}/, "checksum: sha256:XXXX"))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("format: fsad-progress", "kind: fsad-progress"))).toBe("BAD_HEADER");
    expect((await errorOf(good.replace("---\n\n# classHuman", "extra: 1\n---\n\n# classHuman"))).message).toContain(
      'Line 9 should hold the closing "---" line',
    );
  });

  it("BAD_HEADER: an export time that has the right shape and is no real time", async () => {
    const at = "exportedAt: 2026-12-31T18:04:05.000Z";
    expect((await errorOf(good.replace(at, "exportedAt: 2026-99-99T99:99:99.999Z"))).message).toBe('The header of this file is damaged. Line 7 should hold "exportedAt", the export time.');
    expect(await codeOf(good.replace(at, "exportedAt: 2026-02-31T00:00:00.000Z"))).toBe("BAD_HEADER");
    expect((await parse(good.replace(at, "exportedAt: 2028-02-29T00:00:00.000Z"))).ok).toBe(true);
  });

  it("WRONG_FORMAT: the format name is something else", async () => {
    const error = await errorOf(good.replace("format: fsad-progress", "format: someone-elses-notes"));
    expect(error.code).toBe("WRONG_FORMAT");
    expect(error.message).toContain('"someone-elses-notes"');
  });

  it("WRONG_FORMAT: an Outpost 9 progress file", async () => {
    const error = await errorOf(OUTPOST9_FILE);
    expect(error.code).toBe("WRONG_FORMAT");
    expect(error.message).toBe(
      'This file says its format is "outpost9-progress", so it is not a progress file. Choose the .md file this course gave you.',
    );
  });

  it("UNSUPPORTED_VERSION: names the version found and the version read", async () => {
    const error = await errorOf(good.replace("formatVersion: 1", "formatVersion: 2"));
    expect(error.code).toBe("UNSUPPORTED_VERSION");
    expect(error.message).toBe("This file uses progress format version 2. This course reads version 1 only.");
    expect(await codeOf(good.replace("formatVersion: 1", "formatVersion: 0"))).toBe("UNSUPPORTED_VERSION");
  });

  it("shortens and flattens text from the file before showing it", async () => {
    const error = await errorOf(good.replace("formatVersion: 1", `formatVersion: ${"9".repeat(60)}\u0007`));
    expect(error.message).toBe(`This file uses progress format version ${"9".repeat(40)}.... This course reads version 1 only.`);
    expect((await errorOf(good.replace("format: fsad-progress", "format: a\tb"))).message).toContain('"a b"');
  });

  it("WRONG_COURSE: a file from another course", async () => {
    const error = await errorOf(await fileFor({ ...TYPICAL, courseId: "other-course" }));
    expect(error.code).toBe("WRONG_COURSE");
    expect(error.message).toBe('This file is for the course "other-course". This course is "test-course".');
  });

  it("BAD_SECTION: a missing, misplaced or malformed line, with its line number", async () => {
    expect((await errorOf(good.replace("- m1-s1", "- m1-s1: Run the tests"))).message).toBe("Line 24 of this file is not in the progress format.");
    expect((await errorOf(good.replace("# classHuman AI FSAD progress", "# My notes"))).message).toBe(
      "Line 11 of this file is not in the progress format.",
    );
    expect(await codeOf(good.replace("# classHuman AI FSAD progress\n", ""))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("## Completed lessons", "## Lessons"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("- cap\n", "* cap\n"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("- cap\n", "- Cap_1\n"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("- cap\n", "-  cap\n"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("- cap\n", "- cap \n"))).toBe("BAD_SECTION");
    expect(await codeOf(`${good}Thanks for reading.\n`)).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("- cap\n", "> a late note\n"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("\n\n## Completed lessons", "\n \n## Completed lessons"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("\n\n## Completed lessons", "\n\t\n## Completed lessons"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("\n\n## Completed lessons", "\n>\n\n## Completed lessons"))).toBe("BAD_SECTION");
    expect(await codeOf(good.replace("\n\n## Completed lessons", "\n>no space\n\n## Completed lessons"))).toBe("BAD_SECTION");
    expect((await parse(good.replace("\n\n## Completed lessons", "\n> one more note\n\n## Completed lessons"))).ok).toBe(true);
  });

  it("BAD_SECTION: a section that is missing, extra or out of order", async () => {
    expect((await errorOf(good.replace("## Steps done\n", ""))).message).toBe("Line 26 of this file is not in the progress format.");
    expect(await codeOf(good.replace("## Steps done", "## Criteria met").replace(/## Criteria met(?![\s\S]*## Criteria met)/, "## Steps done"))).toBe(
      "BAD_SECTION",
    );
    expect(await codeOf(`${good}\n## Completed lessons\n`)).toBe("BAD_SECTION");
    expect((await errorOf(`${good}\n## Quiz results\n`)).message).toBe("Line 31 of this file is not in the progress format.");
    expect(await codeOf(`${good}\n## Criteria met\n`)).toBe("BAD_SECTION");
  });

  it("BAD_SECTION: a file cut off inside the body", async () => {
    expect((await errorOf(good.slice(0, good.indexOf("## Criteria met")))).message).toBe("A section of this file is missing or damaged.");
    expect(await codeOf(good.slice(0, good.indexOf("## Steps done")))).toBe("BAD_SECTION");
    expect(await codeOf(good.slice(0, good.indexOf("## Completed lessons")))).toBe("BAD_SECTION");
    expect(await codeOf(good.slice(0, good.indexOf("\n# classHuman")))).toBe("BAD_SECTION");
  });

  it("BAD_SECTION: lists the shape rules refuse, even with a matching checksum", async () => {
    const missing = { code: "BAD_SECTION", message: "A section of this file is missing or damaged." };
    expect(await errorOf(await fileFor({ ...TYPICAL, completedLessons: ["m1", "m1"] }))).toEqual(missing);
    expect(await errorOf(await fileFor({ ...TYPICAL, metCriteria: ["cap-c2", "cap-c2"] }))).toEqual(missing);
    const long = "a".repeat(65);
    expect(await errorOf(await fileFor({ ...TYPICAL, doneSteps: [long] }))).toEqual(missing);
    const many = Array.from({ length: 2001 }, (_, position) => `m1-s${position + 1}`);
    expect(await errorOf(await fileFor({ ...EMPTY, doneSteps: many }))).toEqual(missing);
  });

  it("CHECKSUM_MISMATCH: one changed character in the data", async () => {
    const error = await errorOf(good.replace("- m1-s1", "- m1-s2"));
    expect(error.code).toBe("CHECKSUM_MISMATCH");
    expect(error.message).toContain("changed or damaged after it was downloaded");
    expect(await codeOf(good.replace("- cap\n", ""))).toBe("CHECKSUM_MISMATCH");
    expect(await codeOf(good.replace("- cap-c2\n", "- cap-c1\n"))).toBe("CHECKSUM_MISMATCH");
    expect(await codeOf(good.replace("courseVersion: 1.0.0", "courseVersion: 1.0.1"))).toBe("CHECKSUM_MISMATCH");
    const flipped = good.replace(/sha256:([0-9a-f])/, (_match, first: string) => `sha256:${first === "0" ? "1" : "0"}`);
    expect(await codeOf(flipped)).toBe("CHECKSUM_MISMATCH");
  });

  it("CHECKSUM_MISMATCH: an id moved to another section", async () => {
    expect(await codeOf(good.replace("- cap-c2\n", "").replace("- m2-s1\n", "- m2-s1\n- cap-c2\n"))).toBe("CHECKSUM_MISMATCH");
  });

  it("UNKNOWN_ITEMS: lists the ids this course does not have, each once", async () => {
    const error = await errorOf(await fileFor(WITH_UNKNOWN));
    expect(error.code).toBe("UNKNOWN_ITEMS");
    expect(error.items).toEqual(["m1", "m1-s9", "old-s1", "z-gone"]);
    expect(error.message).toContain("names 4 items this course does not have");
    expect((await errorOf(await fileFor({ ...EMPTY, completedLessons: ["old-1"] }))).message).toContain("names 1 item this course");
  });

  it("UNKNOWN_ITEMS: a known id in the wrong list", async () => {
    const error = await errorOf(await fileFor({ ...EMPTY, completedLessons: ["m1-s1"] }));
    expect(error.items).toEqual(["m1-s1"]);
  });

  it("gives each of the 10 codes", async () => {
    const found = new Set<string>([
      await codeOf(new Uint8Array(MAX_FILE_BYTES + 1)),
      await codeOf(new Uint8Array([0xff])),
      await codeOf("no header"),
      await codeOf(good.replace("appVersion: 0.1.0", "appVersion: one")),
      await codeOf(OUTPOST9_FILE),
      await codeOf(good.replace("formatVersion: 1", "formatVersion: 3")),
      await codeOf(await fileFor({ ...TYPICAL, courseId: "other-course" })),
      await codeOf(good.replace("## Steps done", "## Steps")),
      await codeOf(good.replace("- cap\n", "")),
      await codeOf(await fileFor(WITH_UNKNOWN)),
    ]);
    const all: ProgressFileErrorCode[] = [
      "TOO_LARGE", "NOT_TEXT", "NO_HEADER", "BAD_HEADER", "WRONG_FORMAT", "UNSUPPORTED_VERSION", "WRONG_COURSE", "BAD_SECTION", "CHECKSUM_MISMATCH", "UNKNOWN_ITEMS",
    ];
    expect([...found].sort()).toEqual([...all].sort());
  });
});

describe("the order of the import checks", () => {
  it("1 before 2: a file that is too large and not text is TOO_LARGE", async () => {
    expect(await codeOf(new Uint8Array(MAX_FILE_BYTES + 1).fill(0xff))).toBe("TOO_LARGE");
  });

  it("2 before 3: bytes that are not text win over a missing header", async () => {
    expect(await codeOf(new Uint8Array([0x6e, 0x6f, 0xff]))).toBe("NOT_TEXT");
  });

  it("a wrong format beats a damaged later line, a wrong course and a broken body", async () => {
    const damaged = OUTPOST9_FILE.replace("appVersion: 1.0.0", "appVersion: broken").replace(/checksum: .*/, "checksum: none");
    expect(await codeOf(damaged)).toBe("WRONG_FORMAT");
    expect(await codeOf(good.replace("format: fsad-progress", "format: other").replace("courseId: test-course", "futureKey: x"))).toBe("WRONG_FORMAT");
    expect(await codeOf(good.replace("format: fsad-progress", "format: other").replace("formatVersion: 1", "formatVersion: 2"))).toBe("WRONG_FORMAT");
  });

  it("a wrong version beats a damaged later line", async () => {
    const newer = good.replace("formatVersion: 1", "formatVersion: 2").replace("courseId: test-course", "futureKey: x");
    expect(await codeOf(newer)).toBe("UNSUPPORTED_VERSION");
    expect(await codeOf(good.replace("formatVersion: 1", "formatVersion: 2").replace(/\n---\n\n#/, "\n\n#"))).toBe("UNSUPPORTED_VERSION");
  });

  it("a damaged line above the format line still wins over it, because lines are read top to bottom", async () => {
    expect(await codeOf(OUTPOST9_FILE.replace("format: outpost9-progress", "kind: outpost9-progress"))).toBe("BAD_HEADER");
    expect(await codeOf(good.replace("format: fsad-progress", "format:fsad-progress").replace("formatVersion: 1", "formatVersion: 2"))).toBe("BAD_HEADER");
  });

  it("4 before 5: a damaged header line wins over a wrong course", async () => {
    const file = await fileFor({ ...TYPICAL, courseId: "other-course" });
    expect(await codeOf(file.replace("appVersion: 0.1.0", "appVersion: one"))).toBe("BAD_HEADER");
  });

  it("5 before 6: a wrong course wins over a broken body", async () => {
    const file = await fileFor({ ...TYPICAL, courseId: "other-course" });
    expect(await codeOf(file.replace("## Steps done", "## Quiz results"))).toBe("WRONG_COURSE");
  });

  it("6 before 7: a broken body wins over a wrong checksum", async () => {
    expect(await codeOf(good.replace("- cap\n", "- CAP\n"))).toBe("BAD_SECTION");
    const repeated = good.replace("- cap\n", "- cap\n- cap\n");
    expect(await codeOf(repeated)).toBe("BAD_SECTION");
  });

  it("7 before 8: a wrong checksum wins over an unknown id", async () => {
    expect(await codeOf(good.replace("- cap\n", "- gone\n"))).toBe("CHECKSUM_MISMATCH");
    const sealed = await resealed({ ...TYPICAL, completedLessons: ["gone", "m1"] }, "- cap\n", "- gone\n");
    expect(await codeOf(sealed)).toBe("UNKNOWN_ITEMS");
  });

  it("a rejected file gives no state", async () => {
    const result = await parse(good.replace("- cap\n", "- gone\n"));
    expect(result).toEqual({ ok: false, error: expect.objectContaining({ code: "CHECKSUM_MISMATCH" }) });
    expect(result).not.toHaveProperty("state");
  });
});
