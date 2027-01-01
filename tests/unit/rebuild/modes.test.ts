import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Course } from "@/content/types";
import { cleanUp, exited, fakeCommands, killed, ok, shown, tempFolder, tempWorkspace } from "./support/fakes";
import type { Commands, Row, RunResult, Workspace } from "./support/fakes";
import { tinyCourse } from "./support/tiny-course";

interface Plan { readonly actions: readonly unknown[] }
interface Totals { readonly python: { passed: number; skipped: number }; readonly typescript: { passed: number; skipped: number } }
interface Repos { readonly python: boolean; readonly typescript: boolean }

/** The scripts' exports. They are plain JavaScript, so their shape is written down here. */
interface PlanModule { buildPlan(course: Course): Plan }
interface Finished { runFinished(options: { root: string; plan: Plan; totals: Totals; workspace: Workspace; commands: Commands; repos: Repos; fresh: boolean; log: (line: string) => void }): Promise<Row[]> }
interface Lessons { runLessons(options: { plan: Plan; workspace: Workspace; commands: Commands; repos: Repos; log: (line: string) => void }): Promise<Row[]> }

// Loaded by URL because the project does not type-check JavaScript files.
const load = (name: string): Promise<unknown> => import(/* @vite-ignore */ new URL(`../../../scripts/rebuild/${name}.mjs`, import.meta.url).href);
const { buildPlan } = (await load("plan")) as PlanModule;
const { runFinished } = (await load("finished")) as Finished;
const { runLessons } = (await load("lessons")) as Lessons;

afterEach(cleanUp);

const SETUP = '[project]\nname = "rookery"\ndependencies = ["httpx>=0.28"]\n\n[dependency-groups]\ndev = ["pytest>=8.3"]\n';
const MANIFEST = { name: "rookery-ts", scripts: { check: "tsc --noEmit", test: "vitest run" }, engines: { node: ">=24" } };
const LOCKED_PYPROJECT = '[project]\nname = "rookery"\ndependencies = [\n    "anthropic>=2.19,<3",\n    "httpx>=0.28",\n]\n\n[dependency-groups]\ndev = ["pytest>=8.3"]\n';
const NPM_LOCK = '{"lockfileVersion":3,"packages":{"":{}}}\n';
const LOCKED_PACKAGE = JSON.stringify({ ...MANIFEST, dependencies: { "@anthropic-ai/sdk": "^1.19.0", zod: "^4.6.7" }, devDependencies: { vitest: "^5.1.2" } });

/** 4 lessons that hold every kind of action: both repos, 3 kinds of count, and a Python lesson that writes TypeScript. */
const course = (): Course =>
  tinyCourse([
    {
      repo: "rookery",
      lessons: [
        { id: "setup", steps: [{ items: ["$ mkdir -p tests", "file f-setup-1", "$ uv sync", "$ git init", "check pytest says |1 passed|."] }], files: [{ id: "f-setup-1", path: "pyproject.toml", code: SETUP }] },
        { id: "l1", steps: [{ items: ["file f-l1-1", "$ uv run pytest tests/test_l1.py -q", "check pytest reports |8 passed|."] }], files: [{ id: "f-l1-1", path: "tests/test_l1.py" }] },
      ],
    },
    {
      repo: "rookery-ts",
      lessons: [{ id: "t0", steps: [{ items: ["file f-t0-1", "$ npm install zod@^4", "$ npm install -D vitest@^5", "check vitest reports |1 passed|."] }], files: [{ id: "f-t0-1", path: "package.json", code: JSON.stringify(MANIFEST) }] }],
    },
    {
      repo: "rookery",
      lessons: [
        {
          id: "c1",
          steps: [{ items: ['$ uv add "anthropic>=2.19,<3"', "file f-c1-1", "$ cd ~/dev/rookery-ts\nnpm install @anthropic-ai/sdk@^1.19", "$ az bicep build --file main.bicep --outfile main.json", "check pytest says |9 passed, 2 skipped|."] }],
          files: [{ id: "f-c1-1", path: "rookery-ts/test/c1.test.ts", repo: "rookery-ts" }],
        },
      ],
    },
  ]);

const vitest = (tests: string): RunResult => ok(` Test Files  2 passed (2)\n      Tests  ${tests}\n`);
const TOTALS: Totals = { python: { passed: 9, skipped: 2 }, typescript: { passed: 4, skipped: 0 } };

/** A fake repo root that holds the 4 committed lock files. */
function rootWithLocks(pyproject = LOCKED_PYPROJECT): string {
  const root = tempFolder();
  const files: Record<string, string> = { "rookery/pyproject.toml": pyproject, "rookery/uv.lock": "version = 1\n", "rookery-ts/package.json": LOCKED_PACKAGE, "rookery-ts/package-lock.json": NPM_LOCK };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(root, "rebuild/locks", name, ".."), { recursive: true });
    writeFileSync(join(root, "rebuild/locks", `${name}.txt`), text);
  }
  return root;
}

const brief = (rows: readonly Row[]): string[] => rows.map((row) => `${row.lesson} | ${row.what} | ${row.stated} | ${row.real} | ${String(row.ok)}`);

describe("runLessons", () => {
  /** Every test run answers with the count its lesson states. */
  const honest = (_call: unknown, line: string): RunResult | undefined => {
    if (line === "uv run pytest -q") return ok("1 passed in 0.1s");
    if (line === "uv run pytest tests/test_l1.py -q") return ok("8 passed in 0.2s");
    if (line === "npm test") return vitest("1 passed (1)");
    return undefined;
  };

  it("replays 1 lesson at a time, runs the installs as written, and runs each lesson's own test after its last step", async () => {
    const workspace = tempWorkspace();
    let suiteRuns = 0;
    const { commands, calls } = fakeCommands(workspace, (call, line) => {
      if (line === "uv run pytest -q") return (suiteRuns += 1) === 1 ? ok("1 passed in 0.1s") : ok("9 passed, 2 skipped in 0.4s");
      if (line === "npm test") return existsSync(join(workspace.repo("rookery-ts"), "test/c1.test.ts")) ? vitest("4 passed (4)") : vitest("1 passed (1)");
      return honest(call, line);
    });
    const rows = await runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: true, typescript: true }, log: () => {} });
    expect(calls.map(shown)).toEqual([
      "uv sync",
      "uv run pytest -q",
      "uv run pytest tests/test_l1.py -q",
      "npm install --ignore-scripts zod@^4",
      "npm install --ignore-scripts -D vitest@^5",
      "npm test",
      "uv add anthropic>=2.19,<3",
      "npm install --ignore-scripts @anthropic-ai/sdk@^1.19",
      "bicep build main.bicep --outfile main.json",
      "uv run pytest -q",
      "npm run check",
      "npm test",
    ]);
    expect(brief(rows)).toEqual([
      "setup | pytest, whole suite | 1 passed | 1 passed | true",
      "l1 | pytest tests/test_l1.py | 8 passed | 8 passed | true",
      "t0 | npm test | 1 passed | 1 passed | true",
      "c1 | pytest, whole suite | 9 passed, 2 skipped | 9 passed, 2 skipped | true",
      "c1 | npm run check | clean | clean | true",
      "c1 | npm test | none stated | 4 passed | true",
    ]);
    expect(rows.every((row) => row.seconds === 1.5 && row.detail === null)).toBe(true);
  });

  it("writes each lesson's files before that lesson's test runs, and not the next lesson's", async () => {
    const workspace = tempWorkspace();
    const seen: string[] = [];
    const { commands } = fakeCommands(workspace, (call, line) => {
      if (line.startsWith("uv run pytest")) seen.push(`${line}: l1 ${existsSync(join(workspace.repo("rookery"), "tests/test_l1.py"))}, c1 ${existsSync(join(workspace.repo("rookery-ts"), "test/c1.test.ts"))}`);
      return honest(call, line);
    });
    await runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: true, typescript: true }, log: () => {} });
    expect(seen).toEqual(["uv run pytest -q: l1 false, c1 false", "uv run pytest tests/test_l1.py -q: l1 true, c1 false", "uv run pytest -q: l1 true, c1 true"]);
  });

  it("records a count that differs, keeps the tool's output for it, and goes on to the end", async () => {
    const workspace = tempWorkspace();
    const { commands } = fakeCommands(workspace, (call, line) => {
      if (line === "uv run pytest tests/test_l1.py -q") return exited(1, "FAILED tests/test_l1.py::test_x\n1 failed, 7 passed in 0.2s");
      if (line === "npm run check") return exited(2, "src/a.ts(1,1): error TS2322");
      return honest(call, line);
    });
    const logged: string[] = [];
    const rows = await runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: true, typescript: true }, log: (line) => logged.push(line) });
    expect(brief(rows)).toEqual([
      "setup | pytest, whole suite | 1 passed | 1 passed | true",
      "l1 | pytest tests/test_l1.py | 8 passed | 7 passed, 1 failed (exit 1) | false",
      "t0 | npm test | 1 passed | 1 passed | true",
      "c1 | pytest, whole suite | 9 passed, 2 skipped | 1 passed | false",
      "c1 | npm run check | clean | exit 2 | false",
      "c1 | npm test | none stated | 1 passed | true",
    ]);
    expect(rows[1]?.detail).toBe("FAILED tests/test_l1.py::test_x\n1 failed, 7 passed in 0.2s");
    expect(rows[4]?.detail).toBe("src/a.ts(1,1): error TS2322");
    expect(logged).toContain("count  [l1] pytest tests/test_l1.py: stated 8 passed, real 7 passed, 1 failed (exit 1) DIFFERS");
    expect(logged).toContain("said   1 failed, 7 passed in 0.2s");
    expect(logged).toContain("said   Tests  1 passed (1)");
    expect(logged).toContain("count  [setup] pytest, whole suite: stated 1 passed, real 1 passed");
  });

  it("fails the extra TypeScript check when vitest fails or prints no summary", async () => {
    for (const answer of [exited(1, "      Tests  1 failed | 3 passed (4)"), ok("no summary here")]) {
      const workspace = tempWorkspace();
      let testRuns = 0;
      const { commands } = fakeCommands(workspace, (call, line) => (line === "npm test" && (testRuns += 1) === 2 ? answer : honest(call, line)));
      const rows = await runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: true, typescript: true }, log: () => {} });
      expect(rows.at(-1)).toMatchObject({ lesson: "c1", what: "npm test", ok: false });
    }
  });

  it("with only the Python repo chosen, runs no npm install and no TypeScript test, and still writes every file", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace, honest);
    const rows = await runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: true, typescript: false }, log: () => {} });
    expect(calls.map(shown).filter((line) => line.startsWith("npm"))).toEqual([]);
    expect(brief(rows).filter((line) => line.endsWith("null"))).toEqual(["t0 | npm test | 1 passed |  | null", "c1 | npm test | none stated |  | null"]);
    expect(existsSync(join(workspace.repo("rookery-ts"), "test/c1.test.ts"))).toBe(true);
  });

  it("with only the TypeScript repo chosen, runs no uv command", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace, (call, line) => (line === "npm test" ? vitest("1 passed (1)") : honest(call, line)));
    const rows = await runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: false, typescript: true }, log: () => {} });
    expect(calls.map(shown)).toEqual(["npm install --ignore-scripts zod@^4", "npm install --ignore-scripts -D vitest@^5", "npm test", "npm install --ignore-scripts @anthropic-ai/sdk@^1.19", "bicep build main.bicep --outfile main.json", "npm run check", "npm test"]);
    expect(rows.filter((row) => row.ok === null).map((row) => row.lesson)).toEqual(["setup", "l1", "c1"]);
  });

  it("stops the whole run when a test passes its time limit", async () => {
    const workspace = tempWorkspace();
    const { commands } = fakeCommands(workspace, (_call, line) => (line === "uv run pytest -q" ? killed : undefined));
    await expect(runLessons({ plan: buildPlan(course()), workspace, commands, repos: { python: true, typescript: true }, log: () => {} })).rejects.toMatchObject({ exitCode: 2 });
  });
});

describe("runFinished", () => {
  const answers = (_call: unknown, line: string): RunResult | undefined => {
    if (line === "uv run pytest -q") return ok("9 passed, 2 skipped in 0.4s");
    if (line === "npm test") return vitest("4 passed (4)");
    return undefined;
  };
  const options = (workspace: Workspace, commands: Commands, more: Partial<Parameters<Finished["runFinished"]>[0]> = {}) => ({ root: rootWithLocks(), plan: buildPlan(course()), totals: TOTALS, workspace, commands, repos: { python: true, typescript: true }, fresh: false, log: () => {}, ...more });

  it("replays everything, compiles Bicep, installs from the committed locks, then runs both suites once", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace, answers);
    const rows = await runFinished(options(workspace, commands));
    expect(calls.map(shown)).toEqual(["bicep build main.bicep --outfile main.json", "uv sync --locked", "npm ci --ignore-scripts", "uv run pytest -q", "npm run check", "npm test"]);
    expect(brief(rows)).toEqual([
      "finished tree | pytest, whole suite | 9 passed, 2 skipped | 9 passed, 2 skipped | true",
      "finished tree | npm run check | clean | clean | true",
      "finished tree | npm test | 4 passed | 4 passed | true",
    ]);
  });

  it("puts the committed lock files over the replayed project files before it installs", async () => {
    const workspace = tempWorkspace();
    const seen: string[] = [];
    const { commands } = fakeCommands(workspace, (call, line) => {
      if (line === "uv sync --locked") seen.push(readFileSync(join(call.cwd, "pyproject.toml"), "utf8"), readFileSync(join(call.cwd, "uv.lock"), "utf8"));
      if (line === "npm ci --ignore-scripts") seen.push(readFileSync(join(call.cwd, "package.json"), "utf8"), readFileSync(join(call.cwd, "package-lock.json"), "utf8"));
      return answers(call, line);
    });
    await runFinished(options(workspace, commands));
    expect(seen).toEqual([LOCKED_PYPROJECT, "version = 1\n", LOCKED_PACKAGE, NPM_LOCK]);
  });

  it("stops before any install when the committed locks don't fit the lessons", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace, answers);
    const root = rootWithLocks(LOCKED_PYPROJECT.replace('    "anthropic>=2.19,<3",\n', ""));
    await expect(runFinished(options(workspace, commands, { root }))).rejects.toMatchObject({ exitCode: 2, message: expect.stringContaining("dependencies lacks anthropic") as unknown });
    expect(calls.map(shown)).toEqual(["bicep build main.bicep --outfile main.json"]);
  });

  it("reports totals that differ, with the tool's output", async () => {
    const workspace = tempWorkspace();
    const { commands } = fakeCommands(workspace, (_call, line) => (line === "uv run pytest -q" ? exited(1, "1 failed, 8 passed, 2 skipped in 0.4s") : line === "npm test" ? vitest("3 passed (3)") : undefined));
    const rows = await runFinished(options(workspace, commands));
    expect(brief(rows)).toEqual([
      "finished tree | pytest, whole suite | 9 passed, 2 skipped | 8 passed, 2 skipped, 1 failed (exit 1) | false",
      "finished tree | npm run check | clean | clean | true",
      "finished tree | npm test | 4 passed | 3 passed | false",
    ]);
    expect(rows[0]?.detail).toContain("1 failed");
  });

  it("limits installs and test runs to the chosen repo, and nothing else", async () => {
    const python = tempWorkspace();
    const first = fakeCommands(python, answers);
    const rows = await runFinished(options(python, first.commands, { repos: { python: true, typescript: false } }));
    expect(first.calls.map(shown)).toEqual(["bicep build main.bicep --outfile main.json", "uv sync --locked", "uv run pytest -q"]);
    expect(brief(rows)).toEqual(["finished tree | pytest, whole suite | 9 passed, 2 skipped | 9 passed, 2 skipped | true", "finished tree | npm test | 4 passed |  | null"]);
    expect(existsSync(join(python.repo("rookery-ts"), "test/c1.test.ts"))).toBe(true);

    const typescript = tempWorkspace();
    const second = fakeCommands(typescript, answers);
    await runFinished(options(typescript, second.commands, { repos: { python: false, typescript: true } }));
    expect(second.calls.map(shown)).toEqual(["bicep build main.bicep --outfile main.json", "npm ci --ignore-scripts", "npm run check", "npm test"]);
  });

  it("with fresh installs, runs the lessons' own install lines in order and reads no lock file", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace, answers);
    const rows = await runFinished(options(workspace, commands, { fresh: true, root: tempFolder() }));
    expect(calls.map(shown)).toEqual([
      "bicep build main.bicep --outfile main.json",
      "npm install --ignore-scripts zod@^4",
      "npm install --ignore-scripts -D vitest@^5",
      "uv add anthropic>=2.19,<3",
      "npm install --ignore-scripts @anthropic-ai/sdk@^1.19",
      "uv run pytest -q",
      "npm run check",
      "npm test",
    ]);
    expect(rows.every((row) => row.ok === true)).toBe(true);
    expect(readFileSync(join(workspace.repo("rookery"), "pyproject.toml"), "utf8")).toBe(SETUP);
  });

  it("logs every write, every recorded install and every skipped line", async () => {
    const workspace = tempWorkspace();
    const { commands } = fakeCommands(workspace, answers);
    const logged: string[] = [];
    await runFinished(options(workspace, commands, { log: (line) => logged.push(line) }));
    expect(logged).toContain("write  [setup setup-s1] rookery/pyproject.toml (f-setup-1)");
    expect(logged).toContain("record [setup setup-s1] (rookery) uv sync");
    expect(logged).toContain('record [c1 c1-s1] (rookery) uv add "anthropic>=2.19,<3"');
    expect(logged).toContain("skip   [setup setup-s1] git init (not on the allowlist)");
    expect(logged).toContain("locks  the 4 committed lock files fit the lessons and are in the workspace");
    // Each runner's own summary line is logged as printed, after the run it belongs to.
    expect(logged.slice(-2)).toEqual(["said   9 passed, 2 skipped in 0.4s", "said   Tests  4 passed (4)"]);
  });
});
