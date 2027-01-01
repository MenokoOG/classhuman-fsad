import { describe, expect, it } from "vitest";
import type { Course } from "@/content/types";
import { paragraph, tinyCourse } from "./support/tiny-course";
import type { LessonSpec } from "./support/tiny-course";

interface PlanAction {
  readonly type: "write" | "run" | "skip" | "count" | "typescript-check";
  readonly lessonId: string;
  readonly stepId?: string;
  readonly text?: string;
  readonly repo?: string;
  readonly reason?: string;
  readonly action?: { readonly kind: string; readonly [key: string]: unknown };
  readonly [key: string]: unknown;
}
interface Plan { readonly actions: readonly PlanAction[]; readonly neverRead: { readonly breakSteps: number; readonly notes: number; readonly outsideSteps: number; readonly python: number } }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface PlanModule { buildPlan(course: Course): Plan }

// Loaded by URL because the project does not type-check JavaScript files.
const { buildPlan } = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/plan.mjs", import.meta.url).href)) as PlanModule;

const python = (...lessons: LessonSpec[]): Course => tinyCourse([{ repo: "rookery", lessons }]);
const lines = (plan: Plan): string[] =>
  plan.actions.map((action) => {
    if (action.type === "write") return `write ${String(action.repo)}/${String(action.path)}${action.append ? " +" : ""}`;
    if (action.type === "run") return `run ${String(action.repo)}: ${String(action.text)}`;
    if (action.type === "skip") return `skip: ${String(action.text)} (${String(action.reason)})`;
    return action.type;
  });

describe("buildPlan: order", () => {
  it("walks lessons, steps and items in order, and writes each file where its step names it", () => {
    const plan = buildPlan(
      python(
        { id: "a", steps: [{ items: ["$ mkdir -p server", "file f-a-1", "$ touch server/__init__.py"] }, { items: ["file f-a-2"] }], files: [{ id: "f-a-1", path: "one.py" }, { id: "f-a-2", path: "server/two.py" }] },
        { id: "b", steps: [{ items: ["file f-b-1"] }], files: [{ id: "f-b-1", path: "one.py" }] },
      ),
    );
    expect(lines(plan)).toEqual(["run rookery: mkdir -p server", "write rookery/one.py", "run rookery: touch server/__init__.py", "write rookery/server/two.py", "write rookery/one.py"]);
    expect(plan.actions[1]).toMatchObject({ lessonId: "a", stepId: "a-s1", fileId: "f-a-1", code: "f-a-1\n", append: false });
  });

  it("writes files in a break-it step too, and marks an append", () => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: ["file f-a-1"] }, { breakIt: true, items: ["file f-a-2"] }], files: [{ id: "f-a-1", path: "p.toml" }, { id: "f-a-2", path: "p.toml", append: true }] }));
    expect(lines(plan)).toEqual(["write rookery/p.toml", "write rookery/p.toml +"]);
  });

  it("drops the repo folder from a file that belongs to the other repo", () => {
    const plan = buildPlan(python({ id: "c1", steps: [{ items: ["file f-c1-1", "file f-c1-2"] }], files: [{ id: "f-c1-1", path: "tests/a.py" }, { id: "f-c1-2", path: "rookery-ts/src/model/claude.ts", repo: "rookery-ts" }] }));
    expect(lines(plan)).toEqual(["write rookery/tests/a.py", "write rookery-ts/src/model/claude.ts", "typescript-check"]);
  });

  it("stops on a step that names a file the lesson doesn't have", () => {
    expect(() => buildPlan(python({ id: "a", steps: [{ items: ["file f-a-9"] }] }))).toThrow(/a, step a-s1: no reference file f-a-9/);
  });
});

describe("buildPlan: which fences are read", () => {
  const course = python({
    id: "a",
    teach: [{ kind: "command", lang: "bash", code: "uv add in-teach", line: 1 }],
    around: [paragraph("Daily routine"), { kind: "command", lang: "bash", code: "uv add outside", line: 1 }, { kind: "note", variant: "plain", title: "t", text: [], command: { kind: "command", lang: "bash", code: "uv add note-outside", line: 1 }, line: 1 }],
    steps: [
      { items: ["$ uv add inside", "note uv add in-note", "py import os", "A paragraph."] },
      { breakIt: true, items: ["$ uv add in-break", "py x = 1"] },
    ],
  });

  it("reads only bash fences that sit directly in a plain step", () => {
    expect(lines(buildPlan(course))).toEqual(["run rookery: uv add inside"]);
  });

  it("counts the fences it never reads, by where they sit", () => {
    expect(buildPlan(course).neverRead).toEqual({ breakSteps: 2, notes: 2, outsideSteps: 2, python: 1 });
  });

  it("skips a quoted command that runs over several lines as 1 line", () => {
    const plan = buildPlan(python({ id: "m1", steps: [{ items: ['$ uv run python -c "\nimport asyncio\nuv add evil\n"\nuv add good'] }] }));
    expect(lines(plan)).toEqual(['skip: uv run python -c " (a quoted command over 4 lines)', "run rookery: uv add good"]);
  });

  it("logs a line that is on no row as a skip, with its lesson and step", () => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: ["$ git init -b main\ndocker compose up\nMODEL=x uv run python -m server"] }] }));
    expect(plan.actions).toEqual([
      { type: "skip", lessonId: "a", stepId: "a-s1", text: "git init -b main", reason: "not on the allowlist" },
      { type: "skip", lessonId: "a", stepId: "a-s1", text: "docker compose up", reason: "not on the allowlist" },
      { type: "skip", lessonId: "a", stepId: "a-s1", text: "MODEL=x uv run python -m server", reason: "not on the allowlist" },
    ]);
  });
});

describe("buildPlan: the current repo", () => {
  it("starts each lesson in its stage's repo, whatever the lesson before ended in", () => {
    const course = tinyCourse([
      { repo: "rookery-ts", lessons: [{ id: "b6", steps: [{ items: ["$ mkdir -p src/evals"] }] }] },
      { repo: "rookery", lessons: [{ id: "c1", steps: [{ items: ['$ uv add "anthropic>=2.19,<3"'] }] }] },
    ]);
    expect(lines(buildPlan(course))).toEqual(["run rookery-ts: mkdir -p src/evals", 'run rookery: uv add "anthropic>=2.19,<3"']);
  });

  it("keeps a cd to a repo across fences and steps, until the lesson ends", () => {
    const plan = buildPlan(
      python(
        { id: "c1", steps: [{ items: ["$ cd ~/dev/rookery-ts", "$ npm install @anthropic-ai/sdk@^1.19"] }, { items: ["$ mkdir -p src/x", "$ cd ~/dev/rookery\nmkdir -p server/x"] }] },
        { id: "c2", steps: [{ items: ["$ mkdir -p server/claude && touch server/claude/__init__.py"] }] },
      ),
    );
    expect(lines(plan)).toEqual([
      "run rookery-ts: cd ~/dev/rookery-ts",
      "run rookery-ts: npm install @anthropic-ai/sdk@^1.19",
      "run rookery-ts: mkdir -p src/x",
      "run rookery: cd ~/dev/rookery",
      "run rookery: mkdir -p server/x",
      "run rookery: mkdir -p server/claude",
      "run rookery: touch server/claude/__init__.py",
    ]);
  });

  it("resolves relative folders against the current repo, and home paths against the repo they name", () => {
    const plan = buildPlan(python({ id: "t0", steps: [{ items: ["$ mkdir -p ~/dev/rookery-ts/{src,test} && cd ~/dev/rookery-ts\nmkdir -p scripts\ntouch a.ts"] }] }));
    expect(plan.actions.map((action) => action.action)).toEqual([
      { kind: "mkdir", places: [{ repo: "rookery-ts", path: "src" }, { repo: "rookery-ts", path: "test" }] },
      { kind: "cd-repo", repo: "rookery-ts" },
      { kind: "mkdir", places: [{ repo: "rookery-ts", path: "scripts" }] },
      { kind: "touch", places: [{ repo: "rookery-ts", path: "a.ts" }] },
    ]);
  });

  it("skips everything after a cd into another folder, up to cd ..", () => {
    const plan = buildPlan(python({ id: "m6", steps: [{ items: ["$ cd web\nnpm install\nnpm install zod@^4\nuv add requests\ncd ..\nuv add httpx"] }] }));
    expect(lines(plan)).toEqual([
      "skip: cd web (a folder the rebuild doesn't follow)",
      "skip: npm install (inside cd web)",
      "skip: npm install zod@^4 (inside cd web)",
      "skip: uv add requests (inside cd web)",
      "skip: cd .. (the end of cd web)",
      "run rookery: uv add httpx",
    ]);
  });

  it("counts how deep a span went, so 1 cd .. doesn't end a span that went down 2 folders", () => {
    const plan = buildPlan(python({ id: "m6", steps: [{ items: ["$ cd web\ncd src\ncd ..\nmkdir -p made-in-web\nuv add requests\ncd ..\nuv add httpx"] }] }));
    expect(lines(plan)).toEqual([
      "skip: cd web (a folder the rebuild doesn't follow)",
      "skip: cd src (a folder the rebuild doesn't follow)",
      "skip: cd .. (still inside cd web)",
      "skip: mkdir -p made-in-web (inside cd web)",
      "skip: uv add requests (inside cd web)",
      "skip: cd .. (the end of cd web)",
      "run rookery: uv add httpx",
    ]);
  });

  it("counts each folder of a cd that goes down more than 1 at once", () => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: ["$ cd web/src\ncd ..\nuv add one\ncd ..\nuv add two"] }] }));
    expect(lines(plan)).toEqual([
      "skip: cd web/src (a folder the rebuild doesn't follow)",
      "skip: cd .. (still inside cd web/src)",
      "skip: uv add one (inside cd web/src)",
      "skip: cd .. (the end of cd web/src)",
      "run rookery: uv add two",
    ]);
  });

  it.each(["/tmp", "~/notes", "-", "../other", "web/../..", ".hidden", "./web"])("skips to the step's end after cd %s, whose depth it can't count", (target) => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: [`$ cd ${target}\ncd ..\nuv add one\ncd ..\ncd ..\nuv add two`] }, { items: ["$ uv add three"] }] }));
    expect(lines(plan).filter((line) => line.startsWith("run"))).toEqual(["run rookery: uv add three"]);
  });

  it("stays lost after a cd .. with nothing to end, whatever comes after it in the step", () => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: ["$ cd ..\ncd ..\nuv add one\ncd rookery\nuv add two"] }, { items: ["$ uv add three"] }] }));
    expect(lines(plan).filter((line) => line.startsWith("run"))).toEqual(["run rookery: uv add three"]);
  });

  it("ends such a span at a cd to a repo, and at the step's end, across fences", () => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: ["$ cd web", "$ uv add one", "$ cd ~/dev/rookery\nuv add two\ncd web"] }, { items: ["$ uv add three"] }] }));
    expect(lines(plan)).toEqual([
      "skip: cd web (a folder the rebuild doesn't follow)",
      "skip: uv add one (inside cd web)",
      "run rookery: cd ~/dev/rookery",
      "run rookery: uv add two",
      "skip: cd web (a folder the rebuild doesn't follow)",
      "run rookery: uv add three",
    ]);
  });

  it("reads a cd .. with nothing to end as a folder it doesn't follow", () => {
    const plan = buildPlan(python({ id: "a", steps: [{ items: ["$ cd ..\nuv add one"] }] }));
    expect(lines(plan)).toEqual(["skip: cd .. (a folder the rebuild doesn't follow)", "skip: uv add one (inside cd ..)"]);
  });

  it.each([
    ["uv add in the TypeScript repo", "rookery-ts", "$ uv add requests", /a, step a-s1: "uv add requests": this command needs the current repo to be rookery, and it is rookery-ts/],
    ["uv sync in the TypeScript repo", "rookery-ts", "$ uv sync", /needs the current repo to be rookery,/],
    ["npm install in the Python repo", "rookery", "$ npm install zod@^4", /a, step a-s1: "npm install zod@\^4": this command needs the current repo to be rookery-ts, and it is rookery/],
    ["cp -r in the Python repo", "rookery", "$ cp -r ../rookery/evals .", /needs the current repo to be rookery-ts/],
  ] as const)("stops on %s", (_name, repo, line, message) => {
    const course = tinyCourse([{ repo, lessons: [{ id: "a", steps: [{ items: [line] }] }] }]);
    expect(() => buildPlan(course)).toThrow(message);
    expect(() => buildPlan(course)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it("stops on an allowed command with a bad argument, and names the lesson, the step and the line", () => {
    const course = python({ id: "w0", steps: [{ items: ["$ git status"] }, { items: ["$ mkdir -p ok && mkdir -p ../../outside"] }] });
    expect(() => buildPlan(course)).toThrow(/^w0, step w0-s2: "mkdir -p \.\.\/\.\.\/outside": a folder isn't a plain relative path: \.\.\/\.\.\/outside$/);
  });
});

describe("buildPlan: counts", () => {
  it("puts a lesson's stated count after its last step", () => {
    const plan = buildPlan(python({ id: "m1", steps: [{ items: ["$ uv add one", "check Run it and pytest says |4 passed, 1 skipped|."] }, { items: ["$ uv add two"] }] }));
    expect(lines(plan)).toEqual(["run rookery: uv add one", "run rookery: uv add two", "count"]);
    expect(plan.actions.at(-1)).toEqual({ type: "count", lessonId: "m1", stepId: "m1-s1", kind: "python-suite", passed: 4, skipped: 1, testFile: null });
  });

  it("finds the test file of a 1-file count in the step that states it", () => {
    const plan = buildPlan(python({ id: "l1", steps: [{ items: ["$ uv run pytest tests/test_other.py -q"] }, { items: ["$ uv run mypy\nuv run pytest tests/test_l1_fit.py -q", "check pytest reports |8 passed|."] }] }));
    expect(plan.actions.at(-1)).toEqual({ type: "count", lessonId: "l1", stepId: "l1-s2", kind: "python-file", passed: 8, skipped: 0, testFile: "tests/test_l1_fit.py" });
  });

  it.each([
    ["no such line", ["$ uv run pytest -q"], /holds 0 lines/],
    ["2 such lines", ["$ uv run pytest tests/a.py -q\nuv run pytest tests/b.py -q"], /holds 2 lines/],
    ["a path outside tests/", ["$ uv run pytest ../x.py -q"], /holds 0 lines/],
  ])("stops when the step of a 1-file count has %s", (_name, items, message) => {
    expect(() => buildPlan(python({ id: "l1", steps: [{ items: [...items, "check pytest reports |8 passed|."] }] }))).toThrow(message);
  });

  it("reads a vitest count, and asks for no extra TypeScript check in that lesson", () => {
    const course = tinyCourse([{ repo: "rookery-ts", lessons: [{ id: "b1", steps: [{ items: ["file f-b1-1", "check vitest reports |5 passed|."] }], files: [{ id: "f-b1-1", path: "test/b1.test.ts" }] }] }]);
    expect(lines(buildPlan(course))).toEqual(["write rookery-ts/test/b1.test.ts", "count"]);
  });

  it("asks for a TypeScript check after a lesson that wrote TypeScript files and states a Python count", () => {
    const plan = buildPlan(python({ id: "c8", steps: [{ items: ["file f-c8-1", "check pytest says |111 passed, 2 skipped|."] }], files: [{ id: "f-c8-1", path: "rookery-ts/test/c8.test.ts", repo: "rookery-ts" }] }));
    expect(plan.actions.slice(1)).toEqual([expect.objectContaining({ type: "count", kind: "python-suite" }), { type: "typescript-check", lessonId: "c8" }]);
  });

  it("asks for none after a lesson that wrote only Python files", () => {
    expect(lines(buildPlan(python({ id: "a", steps: [{ items: ["file f-a-1"] }], files: [{ id: "f-a-1", path: "a.py" }] })))).toEqual(["write rookery/a.py"]);
  });
});
