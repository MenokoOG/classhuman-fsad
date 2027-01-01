import { describe, expect, it } from "vitest";

interface Row { readonly lesson: string; readonly what: string; readonly stated: string; readonly real: string; readonly ok: boolean | null; readonly seconds: number | null }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Report {
  describe(action: Record<string, unknown>, how?: "replay" | "record"): string;
  planTotals(plan: { actions: readonly Record<string, unknown>[]; neverRead: Record<string, number> }): string[];
  countsTable(rows: readonly Row[]): string[];
}

// Loaded by URL because the project does not type-check JavaScript files.
const report = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/report.mjs", import.meta.url).href)) as Report;

const at = { lessonId: "m1", stepId: "m1-s2" };

describe("describe", () => {
  it("writes 1 line per action, with the lesson and the step", () => {
    expect(report.describe({ type: "write", ...at, repo: "rookery", path: "server/model/types.py", fileId: "f-m1-2", append: false })).toBe("write  [m1 m1-s2] rookery/server/model/types.py (f-m1-2)");
    expect(report.describe({ type: "write", ...at, repo: "rookery", path: "pyproject.toml", fileId: "f-w0-1", append: true })).toBe("append [m1 m1-s2] rookery/pyproject.toml (f-w0-1)");
    expect(report.describe({ type: "skip", ...at, text: "git status", reason: "not on the allowlist" })).toBe("skip   [m1 m1-s2] git status (not on the allowlist)");
    expect(report.describe({ type: "run", ...at, repo: "rookery", text: "mkdir -p server/model" })).toBe("replay [m1 m1-s2] (rookery) mkdir -p server/model");
  });

  it("says when a command was only recorded", () => {
    expect(report.describe({ type: "run", ...at, repo: "rookery", text: "uv add pymongo" }, "record")).toBe("record [m1 m1-s2] (rookery) uv add pymongo");
  });
});

describe("planTotals", () => {
  it("counts writes, allowed lines by kind, skipped lines by reason and the fences never read", () => {
    const run = (kind: string) => ({ type: "run", action: { kind } });
    const skip = (reason: string) => ({ type: "skip", reason });
    const plan = {
      actions: [
        { type: "write", append: false },
        { type: "write", append: true },
        run("mkdir"),
        run("uv-add"),
        run("mkdir"),
        skip("not on the allowlist"),
        skip("a quoted command over 7 lines"),
        skip("a quoted command over 5 lines"),
        skip("inside cd web"),
        skip("the end of cd web"),
        { type: "count" },
        { type: "typescript-check" },
      ],
      neverRead: { breakSteps: 4, notes: 3, outsideSteps: 2, python: 1 },
    };
    expect(report.planTotals(plan)).toEqual([
      "files written: 2 (1 append)",
      "command lines on the allowlist: 3 (mkdir: 2, uv-add: 1)",
      "command lines skipped: 5 (not on the allowlist: 1, a quoted command: 2, inside cd a folder: 1, the end of cd a folder: 1)",
      "command fences never read: 10 (break-it steps: 4, notes: 3, outside the steps: 2, Python snippets: 1)",
      "stated counts: 1",
    ]);
  });
});

describe("countsTable", () => {
  it("lines the columns up, and marks a row that differs or wasn't run", () => {
    const rows: Row[] = [
      { lesson: "setup", what: "pytest, whole suite", stated: "1 passed", real: "1 passed", ok: true, seconds: 2.04 },
      { lesson: "capstone", what: "pytest, whole suite", stated: "127 passed, 3 skipped", real: "126 passed, 3 skipped, 1 failed (exit 1)", ok: false, seconds: 31.5 },
      { lesson: "t0", what: "npm test", stated: "1 passed", real: "", ok: null, seconds: null },
    ];
    expect(report.countsTable(rows)).toEqual([
      "lesson    test run             stated                 real                                      result   time",
      "--------  -------------------  ---------------------  ----------------------------------------  -------  ------",
      "setup     pytest, whole suite  1 passed               1 passed                                  ok       2.0 s",
      "capstone  pytest, whole suite  127 passed, 3 skipped  126 passed, 3 skipped, 1 failed (exit 1)  DIFFERS  31.5 s",
      "t0        npm test             1 passed                                                         not run",
    ]);
  });

  it("writes the 2 head lines for an empty table", () => {
    expect(report.countsTable([])).toEqual(["lesson  test run  stated  real  result  time", "------  --------  ------  ----  ------  ----"]);
  });
});
