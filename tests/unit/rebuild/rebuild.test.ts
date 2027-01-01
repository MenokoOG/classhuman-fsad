import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ContentError, ContentErrors } from "@/content/content-errors";
import type { Course } from "@/content/types";
import { cleanUp, exited, fakeExec, ok, shown, tempFolder, tempWorkspace, TOOLS } from "./support/fakes";
import type { Call, Exec, RunResult, Tools, Workspace } from "./support/fakes";
import { tinyCourse } from "./support/tiny-course";

interface Options { readonly installTools: boolean; readonly mode: "finished" | "lessons"; readonly repo: "all" | "python" | "typescript"; readonly fresh: boolean; readonly writeLocks: boolean; readonly keep: boolean }
interface Overrides {
  root?: string;
  log?: (line: string) => void;
  error?: (line: string) => void;
  loadCourse?: (root: string) => Course;
  createWorkspace?: () => Workspace;
  prepareTools?: (root: string, home: string) => Promise<Tools>;
  installTools?: (root: string, options: { log: (line: string) => void }) => Promise<void>;
  exec?: Exec;
}

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Rebuild { parseArgs(argv: readonly string[]): Options; main(argv: readonly string[], overrides?: Overrides): Promise<number> }

// Loaded by URL because the project does not type-check JavaScript files.
const rebuild = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild.mjs", import.meta.url).href)) as Rebuild;

afterEach(cleanUp);

const SETUP = '[project]\nname = "rookery"\ndependencies = ["httpx>=0.28"]\n\n[dependency-groups]\ndev = ["pytest>=8.3"]\n';
const MANIFEST = { name: "rookery-ts", scripts: { test: "vitest run" }, engines: { node: ">=24" } };
const TESTED = ["The finished tree passes 5 tests, and 1 are skipped.", "2 tests and the type check pass."];

const course = (tested: readonly string[] = TESTED): Course =>
  tinyCourse(
    [
      { repo: "rookery", lessons: [{ id: "setup", steps: [{ items: ["file f-setup-1", "$ uv sync\ngit init", "$ uv add pymongo", "check pytest says |5 passed, 1 skipped|."] }], files: [{ id: "f-setup-1", path: "pyproject.toml", code: SETUP }] }] },
      { repo: "rookery-ts", lessons: [{ id: "t0", steps: [{ items: ["file f-t0-1", "$ npm install zod@^4", "check vitest reports |2 passed|."] }], files: [{ id: "f-t0-1", path: "package.json", code: JSON.stringify(MANIFEST) }] }] },
    ],
    tested,
  );

const answers = (_call: Call, line: string): RunResult | undefined => {
  if (line === "uv run pytest -q") return ok("5 passed, 1 skipped in 0.3s");
  if (line === "npm test") return ok("      Tests  2 passed (2)");
  return undefined;
};

/** Run `main` with stand-ins for everything that would touch the network or start a program. */
async function run(argv: readonly string[], more: Overrides & { answer?: typeof answers } = {}) {
  const { answer = answers, ...overrides } = more;
  const out: string[] = [];
  const err: string[] = [];
  const { exec, calls } = fakeExec(answer);
  const workspaces: Workspace[] = [];
  const code = await rebuild.main(argv, {
    root: tempFolder(),
    log: (line) => out.push(line),
    error: (line) => err.push(line),
    loadCourse: () => course(),
    createWorkspace: () => {
      const workspace = tempWorkspace();
      workspaces.push(workspace);
      return workspace;
    },
    prepareTools: async () => TOOLS,
    exec,
    ...overrides,
  });
  return { code, out, err, calls, workspace: workspaces[0] };
}

/** A fake repo root that holds lock files fitting `course()`. */
function rootWithLocks(): string {
  const root = tempFolder();
  const files: Record<string, string> = {
    "rookery/pyproject.toml": '[project]\nname = "rookery"\ndependencies = ["httpx>=0.28", "pymongo>=4"]\n\n[dependency-groups]\ndev = ["pytest>=8.3"]\n',
    "rookery/uv.lock": "version = 1\n",
    "rookery-ts/package.json": JSON.stringify({ ...MANIFEST, dependencies: { zod: "^4.0.0" } }),
    "rookery-ts/package-lock.json": '{"lockfileVersion":3,"packages":{"":{}}}\n',
  };
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(root, "rebuild/locks", name, ".."), { recursive: true });
    writeFileSync(join(root, "rebuild/locks", `${name}.txt`), text);
  }
  return root;
}

describe("parseArgs", () => {
  it("defaults to the finished tree and both repos", () => {
    expect(rebuild.parseArgs([])).toEqual({ installTools: false, mode: "finished", repo: "all", fresh: false, writeLocks: false, keep: false });
  });

  it("reads every flag", () => {
    expect(rebuild.parseArgs(["--mode", "lessons", "--repo", "all", "--write-locks", "--keep"])).toEqual({ installTools: false, mode: "lessons", repo: "all", fresh: false, writeLocks: true, keep: true });
    expect(rebuild.parseArgs(["--mode", "finished", "--repo", "typescript", "--fresh"])).toMatchObject({ mode: "finished", repo: "typescript", fresh: true });
    expect(rebuild.parseArgs(["--repo", "python"])).toMatchObject({ repo: "python" });
    expect(rebuild.parseArgs(["--install-tools"])).toMatchObject({ installTools: true });
  });

  it.each([
    [["--mode", "fast"], /--mode takes one of: finished, lessons/],
    [["--mode"], /--mode takes one of/],
    [["--repo", "rust"], /--repo takes one of: all, python, typescript/],
    [["--verbose"], /unknown argument: --verbose/],
    [["toString"], /unknown argument: toString/],
    [["__proto__"], /unknown argument: __proto__/],
    [["lessons"], /unknown argument: lessons/],
    [["--mode", "lessons", "--fresh"], /--fresh goes with --mode finished/],
    [["--write-locks"], /--write-locks goes with --mode lessons --repo all/],
    [["--mode", "lessons", "--repo", "python", "--write-locks"], /--write-locks goes with/],
  ])("refuses %j", (argv, message) => {
    expect(() => rebuild.parseArgs(argv)).toThrow(message);
    expect(() => rebuild.parseArgs(argv)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });
});

describe("main", () => {
  it("returns 0 when every count matches, and prints the log, the totals and the table", async () => {
    const { code, out, err, calls } = await run(["--mode", "lessons"]);
    expect(code).toBe(0);
    expect(err).toEqual([]);
    expect(calls.map(shown)).toEqual(["uv sync", "uv add pymongo", "uv run pytest -q", "npm install --ignore-scripts zod@^4", "npm test"]);
    expect(out[0]).toBe("rebuild: mode lessons, repo all");
    expect(out).toContain("rebuild: tools node 24.0.0, uv 1.2.3, python 3.13.99, bicep 0.9.1, npm 11.0.0");
    expect(out).toContain("skip   [setup setup-s1] git init (not on the allowlist)");
    expect(out).toContain("files written: 2 (0 append)");
    expect(out).toContain("command lines on the allowlist: 3 (uv-sync: 1, uv-add: 1, npm-install: 1)");
    expect(out.some((line) => /^setup\s+pytest, whole suite\s+5 passed, 1 skipped\s+5 passed, 1 skipped\s+ok\s+1\.5 s$/.test(line))).toBe(true);
    expect(out.at(-1)).toBe("\nrebuild: 2 of 2 checks match");
  });

  it("returns 1 when a count differs, and prints the stated count, the real one and the tool's output", async () => {
    const { code, out } = await run(["--mode", "lessons"], { answer: (call, line) => (line === "uv run pytest -q" ? exited(1, "FAILED tests/test_a.py::test_b\n1 failed, 4 passed, 1 skipped in 0.3s") : answers(call, line)) });
    expect(code).toBe(1);
    expect(out).toContain("\nsetup, pytest, whole suite: stated 5 passed, 1 skipped, real 4 passed, 1 skipped, 1 failed (exit 1)\nFAILED tests/test_a.py::test_b\n1 failed, 4 passed, 1 skipped in 0.3s");
    expect(out.at(-1)).toBe("\nrebuild: 1 of 2 checks match, 1 differ");
  });

  it("runs the finished tree from the committed locks by default", async () => {
    const { code, calls, out } = await run([], { root: rootWithLocks() });
    expect(code).toBe(0);
    expect(calls.map(shown)).toEqual(["uv sync --locked", "npm ci --ignore-scripts", "uv run pytest -q", "npm run check", "npm test"]);
    expect(out[0]).toBe("rebuild: mode finished, repo all");
    expect(out.at(-1)).toBe("\nrebuild: 3 of 3 checks match");
  });

  it("returns 2 and says how to make the locks when they're missing", async () => {
    const { code, err, calls } = await run([]);
    expect(code).toBe(2);
    expect(err).toEqual([expect.stringMatching(/^rebuild: rebuild\/locks\/rookery\/pyproject\.toml\.txt is missing\. Make the lock files with/)]);
    expect(calls).toEqual([]);
  });

  it("says fresh installs in the first line, and counts only the chosen repo's checks", async () => {
    const { code, out } = await run(["--fresh", "--repo", "python"]);
    expect(code).toBe(0);
    expect(out[0]).toBe("rebuild: mode finished (fresh installs), repo python");
    expect(out.at(-1)).toBe("\nrebuild: 1 of 1 checks match");
  });

  it("removes the workspace and the home when it ends, also after a failure", async () => {
    const good = await run(["--mode", "lessons"]);
    expect(existsSync(good.workspace?.root ?? "")).toBe(false);
    expect(existsSync(good.workspace?.home ?? "")).toBe(false);
    const bad = await run(["--mode", "lessons"], { answer: (_call, line) => (line === "uv sync" ? exited(1, "", "no network") : undefined) });
    expect(bad.code).toBe(2);
    expect(bad.err[0]).toMatch(/^rebuild: setup, step setup-s1: "uv sync": "uv sync" failed \(exit code 1\):\nno network$/);
    expect(existsSync(bad.workspace?.root ?? "")).toBe(false);
  });

  it("keeps both folders with --keep and says where they are", async () => {
    const { out, workspace } = await run(["--mode", "lessons", "--keep"]);
    expect(existsSync(join(workspace?.repo("rookery") ?? "", "pyproject.toml"))).toBe(true);
    expect(out).toContain(`rebuild: kept ${workspace?.root} and ${workspace?.home}`);
  });

  it("writes the run's 4 lock files into the repo with --write-locks", async () => {
    const root = tempFolder();
    const { code, out } = await run(["--mode", "lessons", "--write-locks"], {
      root,
      answer: (call, line) => {
        if (line === "uv sync") writeFileSync(join(call.cwd, "uv.lock"), "from this run\n");
        if (line.startsWith("npm install")) writeFileSync(join(call.cwd, "package-lock.json"), "{}\n");
        return answers(call, line);
      },
    });
    expect(code).toBe(0);
    expect(readFileSync(join(root, "rebuild/locks/rookery/uv.lock.txt"), "utf8")).toBe("from this run\n");
    expect(readFileSync(join(root, "rebuild/locks/rookery/pyproject.toml.txt"), "utf8")).toBe(SETUP);
    expect(existsSync(join(root, "rebuild/locks/rookery-ts/package-lock.json.txt"))).toBe(true);
    expect(out).toContain("rebuild: the 4 lock files of this run are now in rebuild/locks/");
  });

  it("returns 2 with the tool's name when a tool is missing or fails its hash, and starts nothing", async () => {
    const { RebuildError } = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/errors.mjs", import.meta.url).href)) as { RebuildError: new (message: string) => Error };
    const { code, err, calls, workspace } = await run(["--mode", "lessons"], { prepareTools: async () => { throw new RebuildError("bicep fails its hash"); } });
    expect(code).toBe(2);
    expect(err).toEqual(["rebuild: bicep fails its hash"]);
    expect(calls).toEqual([]);
    expect(existsSync(workspace?.root ?? "")).toBe(false);
  });

  it("returns 2 on a bad command line, before anything is loaded", async () => {
    let loaded = false;
    const { code, err } = await run(["--mode", "everything"], { loadCourse: () => { loaded = true; return course(); } });
    expect(code).toBe(2);
    expect(err).toEqual(["rebuild: --mode takes one of: finished, lessons"]);
    expect(loaded).toBe(false);
  });

  it("returns 2 and every fault when the content doesn't load", async () => {
    const { code, err } = await run([], { loadCourse: () => { throw new ContentErrors([new ContentError("content/a.md", 3, "steps", "no check"), new ContentError("content/b.md", 0, "file", "empty")]); } });
    expect(code).toBe(2);
    expect(err).toEqual(["rebuild: the content doesn't load:\ncontent/a.md:3: steps: no check\ncontent/b.md: file: empty"]);
  });

  it("returns 2 when the tested page and the lessons disagree, before a workspace is made", async () => {
    const { code, err, workspace } = await run([], { loadCourse: () => course(["The finished tree passes 6 tests, and 1 are skipped.", TESTED[1] ?? ""]) });
    expect(code).toBe(2);
    expect(err[0]).toMatch(/the lessons add up to 5 passed and 1 skipped/);
    expect(workspace).toBeUndefined();
  });

  it("returns 2 and prints the stack for an error that isn't its own, since 1 means a count differs", async () => {
    const { code, err } = await run([], { loadCourse: () => { throw new TypeError("a bug"); } });
    expect(code).toBe(2);
    expect(err[0]).toMatch(/^rebuild: a fault in the script itself:\nTypeError: a bug\n\s+at /);
  });

  it("returns 2 and names every lesson that doesn't state exactly 1 count", async () => {
    const bare = tinyCourse([{ repo: "rookery", lessons: [{ id: "setup", steps: [{ items: ["check pytest says |5 passed, 1 skipped|."] }] }, { id: "m1", steps: [{ items: ["check pytest shows nothing."] }] }] }], TESTED);
    const { code, err } = await run([], { loadCourse: () => bare });
    expect(code).toBe(2);
    expect(err).toEqual(["rebuild: each lesson must state exactly 1 test count: m1 states 0"]);
  });

  it("leaves the committed lock files alone when a count differs", async () => {
    const root = tempFolder();
    const { code, out } = await run(["--mode", "lessons", "--write-locks"], { root, answer: (call, line) => (line === "uv run pytest -q" ? ok("4 passed, 1 skipped in 0.3s") : answers(call, line)) });
    expect(code).toBe(1);
    expect(existsSync(join(root, "rebuild"))).toBe(false);
    expect(out).toContain("rebuild: rebuild/locks/ is unchanged, because a count differs");
  });

  it("only downloads the tools with --install-tools", async () => {
    const asked: string[] = [];
    const root = tempFolder();
    const { code, calls, workspace } = await run(["--install-tools"], { root, installTools: async (from, { log }) => { asked.push(from); log("installed"); } });
    expect(code).toBe(0);
    expect(asked).toEqual([root]);
    expect(calls).toEqual([]);
    expect(workspace).toBeUndefined();
  });
});
