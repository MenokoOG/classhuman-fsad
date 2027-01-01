import { describe, expect, it } from "vitest";

interface Counts { readonly passed: number; readonly failed: number; readonly skipped: number; readonly errors: number; readonly other?: readonly string[] }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Results {
  pytestSummary(output: string): string | null;
  vitestSummary(output: string): string | null;
  parsePytest(output: string): Counts | null;
  parseVitest(output: string): Counts | null;
  showCounts(counts: Counts | null): string;
  matches(stated: { passed: number; skipped: number }, found: Counts | null, code: number | null): boolean;
}

// Loaded by URL because the project does not type-check JavaScript files.
const results = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/results.mjs", import.meta.url).href)) as Results;

const ESC = String.fromCharCode(27);
const counts = (passed: number, skipped = 0, failed = 0, errors = 0): Counts => ({ passed, failed, skipped, errors });

describe("parsePytest", () => {
  it.each([
    ["the quiet summary", "........ss.\n342 passed, 3 skipped in 41.20s\n", counts(342, 3)],
    ["a summary with warnings", "....\n4 passed, 2 warnings in 0.12s\n", counts(4)],
    ["the long summary with bars", "collected 9 items\n\n========================= 9 passed in 0.31s =========================\n", counts(9)],
    ["a run over a minute", "========== 280 passed, 3 skipped in 75.02s (0:01:15) ==========\n", counts(280, 3)],
    ["failures", "FAILED tests/test_a.py::test_x\n1 failed, 33 passed, 2 skipped in 2.00s\n", counts(33, 2, 1)],
    ["a collection error", "ERROR tests/test_f1.py\n!!!!! Interrupted: 1 error during collection !!!!!\n1 error in 0.40s\n", counts(0, 0, 0, 1)],
    ["several errors", "5 passed, 2 errors in 1.00s", counts(5, 0, 0, 2)],
    ["no test at all", "\nno tests ran in 0.01s\n", counts(0)],
    ["color codes", `${ESC}[32m${ESC}[1m7 passed${ESC}[0m${ESC}[32m in 0.05s${ESC}[0m\n`, counts(7)],
  ])("reads %s", (_name, output, expected) => {
    expect(results.parsePytest(output)).toEqual(expected);
  });

  it("keeps every count no lesson states, as printed", () => {
    expect(results.parsePytest("342 passed, 3 skipped, 2 xfailed, 1 xpassed, 5 deselected, 1 warning in 1.00s")).toEqual({ ...counts(342, 3), other: ["2 xfailed", "1 xpassed", "5 deselected"] });
    expect(results.parseVitest("      Tests  38 passed | 1 expected fail (39)")).toEqual({ ...counts(38), other: ["1 expected fail"] });
  });

  it("takes the last summary line when the output holds 2", () => {
    expect(results.parsePytest("3 passed in 0.10s\nsome log line\n8 passed in 0.20s\n")).toEqual(counts(8));
  });

  it("finds nothing in output with no summary line", () => {
    expect(results.parsePytest("error: Failed to spawn: `pytest`\n")).toBeNull();
    expect(results.parsePytest("the test took 4 passed attempts in 3s of work")).toBeNull();
    expect(results.parsePytest("")).toBeNull();
  });
});

describe("the runner's own summary line", () => {
  it("is kept as printed, without color codes or outer spaces", () => {
    expect(results.pytestSummary(`....\n${ESC}[32m342 passed${ESC}[0m, ${ESC}[33m3 skipped${ESC}[0m in 23.61s\n`)).toBe("342 passed, 3 skipped in 23.61s");
    expect(results.pytestSummary("===== 9 passed in 0.31s =====\n")).toBe("===== 9 passed in 0.31s =====");
    expect(results.vitestSummary(" Test Files  9 passed (9)\n      Tests  39 passed (39)\n")).toBe("Tests  39 passed (39)");
  });

  it("is null when the runner printed none", () => {
    expect(results.pytestSummary("error: Failed to spawn")).toBeNull();
    expect(results.vitestSummary("Error: Cannot find module")).toBeNull();
  });
});

describe("parseVitest", () => {
  const summary = (tests: string): string => `\n RUN  v5.1.2 /tmp/rookery-ts\n\n ✓ test/b1.test.ts (5 tests) 12ms\n\n Test Files  9 passed (9)\n      Tests  ${tests}\n   Start at  10:00:00\n   Duration  1.20s\n`;

  it.each([
    ["a clean run", "39 passed (39)", counts(39)],
    ["a failure", "1 failed | 38 passed (39)", counts(38, 0, 1)],
    ["skipped and todo tests", "2 failed | 30 passed | 3 skipped | 1 todo (36)", counts(30, 4, 2)],
  ])("reads %s", (_name, tests, expected) => {
    expect(results.parseVitest(summary(tests))).toEqual(expected);
  });

  it("reads through color codes", () => {
    expect(results.parseVitest(`${ESC}[2m      Tests ${ESC}[22m ${ESC}[1m${ESC}[32m34 passed${ESC}[39m${ESC}[22m${ESC}[90m (34)${ESC}[39m\n`)).toEqual(counts(34));
  });

  it("finds nothing when vitest never got to a summary", () => {
    expect(results.parseVitest("Error: Cannot find module 'zod'\n")).toBeNull();
    expect(results.parseVitest(" Test Files  9 passed (9)\n")).toBeNull();
  });
});

describe("showCounts", () => {
  it("writes the count the way the lessons do, and adds failures and errors", () => {
    expect(results.showCounts(counts(342, 3))).toBe("342 passed, 3 skipped");
    expect(results.showCounts(counts(34))).toBe("34 passed");
    expect(results.showCounts(counts(33, 2, 1, 4))).toBe("33 passed, 2 skipped, 1 failed, 4 errors");
    expect(results.showCounts({ ...counts(33), other: ["5 deselected"] })).toBe("33 passed, 5 deselected");
    expect(results.showCounts(null)).toBe("no summary line");
  });
});

describe("matches", () => {
  const stated = { passed: 342, skipped: 3 };

  it("is true only for the same numbers, nothing failed and exit code 0", () => {
    expect(results.matches(stated, counts(342, 3), 0)).toBe(true);
  });

  it.each([
    ["1 test fewer", counts(341, 3), 0],
    ["1 test more", counts(343, 3), 0],
    ["another skipped count", counts(342, 2), 0],
    ["a failed test", counts(342, 3, 1), 1],
    ["an error", counts(342, 3, 0, 1), 1],
    ["the right numbers and a failing exit code", counts(342, 3), 1],
    ["a count no lesson states", { ...counts(342, 3), other: ["5 deselected"] }, 0],
    ["a run that was killed", counts(342, 3), null],
  ])("is false for %s", (_name, found, code) => {
    expect(results.matches(stated, found, code)).toBe(false);
  });

  it("is false when there is no summary to read", () => {
    expect(results.matches(stated, null, 0)).toBe(false);
  });
});
