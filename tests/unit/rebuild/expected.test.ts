import { describe, expect, it } from "vitest";
import { statedCounts } from "@/content/stated-counts";
import type { StatedCount } from "@/content/stated-counts";
import type { Course } from "@/content/types";
import { tinyCourse } from "./support/tiny-course";

interface Totals { readonly python: { readonly passed: number; readonly skipped: number }; readonly typescript: { readonly passed: number; readonly skipped: number } }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Expected { expectedTotals(course: Course, counts: readonly StatedCount[]): Totals }

// Loaded by URL because the project does not type-check JavaScript files.
const { expectedTotals } = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/expected.mjs", import.meta.url).href)) as Expected;

const PYTHON = "Each count in a lesson matched. The finished tree passes 342 tests, and 3 are skipped because they need a database server.";
const TYPESCRIPT = "39 tests and the type check pass. They ran on Node 22.";

/** A course whose lessons state a whole-suite count, then single-file counts, and whose tested page holds `tested`. */
function course(tested: readonly string[], suite = "280 passed, 3 skipped", files = [10, 52]): Course {
  const step = (check: string) => ({ items: ["$ uv run pytest tests/test_x.py -q", `check ${check}`] });
  return tinyCourse(
    [
      {
        repo: "rookery",
        lessons: [
          { id: "m1", steps: [step("pytest says |4 passed|.")] },
          { id: "l1", steps: [step("pytest reports |8 passed|.")] },
          { id: "g0", steps: [step(`pytest says |${suite}|.`)] },
          ...files.map((count, index) => ({ id: `g${index + 1}`, steps: [step(`pytest reports |${count} passed|.`)] })),
        ],
      },
      { repo: "rookery-ts", lessons: [{ id: "b6", steps: [step("vitest reports |34 passed|.")] }] },
    ],
    tested,
  );
}

const totals = (built: Course): Totals => expectedTotals(built, statedCounts(built));

describe("expectedTotals", () => {
  it("reads both totals from the tested page", () => {
    expect(totals(course(["All of this ran on one day.", PYTHON, TYPESCRIPT]))).toEqual({ python: { passed: 342, skipped: 3 }, typescript: { passed: 39, skipped: 0 } });
  });

  it("reads through inline marks in the paragraph", () => {
    const built = course([TYPESCRIPT]);
    (built.pages.tested.blocks as unknown[]).push({ kind: "paragraph", line: 1, text: [{ kind: "text", text: "The finished tree " }, { kind: "strong", children: [{ kind: "text", text: "passes 342 tests" }] }, { kind: "text", text: ", and " }, { kind: "code", text: "3" }, { kind: "text", text: " are skipped." }] });
    expect(totals(built).python).toEqual({ passed: 342, skipped: 3 });
  });

  it.each([
    ["the Python total is missing", [TYPESCRIPT], /states the Python total 0 times/],
    ["the Python total is there twice", [PYTHON, PYTHON, TYPESCRIPT], /states the Python total 2 times/],
    ["one paragraph states the Python total twice", [`${PYTHON} ${PYTHON}`, TYPESCRIPT], /states the Python total 2 times/],
    ["the TypeScript total is missing", [PYTHON], /states the TypeScript total 0 times/],
    ["the TypeScript total isn't at the start of its paragraph", [PYTHON, `In all, ${TYPESCRIPT}`], /states the TypeScript total 0 times/],
    ["the TypeScript total is there twice", [PYTHON, TYPESCRIPT, TYPESCRIPT], /states the TypeScript total 2 times/],
  ])("stops when %s", (_name, tested, message) => {
    expect(() => totals(course(tested))).toThrow(message);
  });

  it("reads totals only from paragraphs", () => {
    const built = course([PYTHON, TYPESCRIPT]);
    (built.pages.tested.blocks as unknown[]).push({ kind: "small", line: 1, text: [{ kind: "text", text: TYPESCRIPT }] }, { kind: "heading", line: 1, text: PYTHON, anchor: null });
    expect(totals(built).typescript.passed).toBe(39);
  });

  it("stops when the lessons don't add up to the page's Python total", () => {
    expect(() => totals(course([PYTHON, TYPESCRIPT], "280 passed, 3 skipped", [10, 51]))).toThrow(/the lessons add up to 341 passed and 3 skipped \(g0 states 280, and 2 later lessons add the rest\), and the tested page states 342 and 3/);
  });

  it("stops when the last whole-suite count names another number of skipped tests", () => {
    expect(() => totals(course([PYTHON, TYPESCRIPT], "280 passed, 2 skipped"))).toThrow(/342 and 3/);
  });

  it("adds only the single-file counts after the last whole-suite count", () => {
    expect(totals(course([PYTHON, TYPESCRIPT], "342 passed, 3 skipped", [])).python.passed).toBe(342);
  });

  it("stops when no lesson states a whole-suite count", () => {
    const built = tinyCourse([{ repo: "rookery", lessons: [{ id: "a", steps: [{ items: ["A paragraph."] }] }] }], [PYTHON, TYPESCRIPT]);
    expect(() => totals(built)).toThrow(/no lesson states a count for the whole Python suite/);
  });
});
