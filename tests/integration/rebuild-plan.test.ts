import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadCourse } from "@/content/load-course";
import { statedCounts } from "@/content/stated-counts";
import type { StatedCount } from "@/content/stated-counts";
import type { Course } from "@/content/types";
import { courseLessons } from "@/content/walk-course";
import { cleanUp, fakeCommands, ok, shown, tempWorkspace } from "../unit/rebuild/support/fakes";
import type { Commands, Row, RunResult, Workspace } from "../unit/rebuild/support/fakes";

interface Action {
  readonly type: "write" | "run" | "skip" | "count" | "typescript-check";
  readonly lessonId: string;
  readonly stepId: string;
  readonly text: string;
  readonly repo: string;
  readonly path: string;
  readonly append: boolean;
  readonly code: string;
  readonly fileId: string;
  readonly kind: StatedCount["kind"];
  readonly passed: number;
  readonly skipped: number;
  readonly testFile: string | null;
  readonly action: { readonly kind: string };
}
interface Plan { readonly actions: readonly Action[]; readonly neverRead: Record<string, number> }
interface Requirement { readonly extras: readonly string[]; readonly specifier: string }

/** The scripts' exports. They are plain JavaScript, so their shape is written down here. */
interface PlanModule { buildPlan(course: Course): Plan }
interface Report { describe(action: Action): string; planTotals(plan: Plan): string[] }
interface Expected { expectedTotals(course: Course, counts: readonly StatedCount[]): { python: { passed: number; skipped: number }; typescript: { passed: number; skipped: number } } }
interface Locks { lessonDependencies(plan: Plan): { python: { main: Map<string, Requirement>; dev: Map<string, Requirement>; appended: string[] }; typescript: { dependencies: string[]; devDependencies: string[] } } }
interface Lessons { runLessons(options: { plan: Plan; workspace: Workspace; commands: Commands; repos: { python: boolean; typescript: boolean }; log: (line: string) => void }): Promise<Row[]> }

// Loaded by URL because the project does not type-check JavaScript files.
const load = (name: string): Promise<unknown> => import(/* @vite-ignore */ new URL(`../../scripts/rebuild/${name}.mjs`, import.meta.url).href);
const { buildPlan } = (await load("plan")) as PlanModule;
const report = (await load("report")) as Report;
const { expectedTotals } = (await load("expected")) as Expected;
const { lessonDependencies } = (await load("lock-faults")) as Locks;
const { runLessons } = (await load("lessons")) as Lessons;

const course = loadCourse();
const plan = buildPlan(course);
const of = (type: Action["type"]): Action[] => plan.actions.filter((action) => action.type === type);
const lessonIds = courseLessons(course).map((lesson) => lesson.id);

afterAll(cleanUp);

describe("the rebuild plan of the real course", () => {
  it("replays and skips exactly these command lines", () => {
    // Read this list line by line when it changes: a line under "replay" is one the rebuild acts on.
    expect([...of("run"), ...of("skip")].map((action) => report.describe(action)).join("\n")).toMatchSnapshot();
  });

  it("holds these totals", () => {
    expect(report.planTotals(plan)).toEqual([
      "files written: 247 (1 append)",
      "command lines on the allowlist: 64 (mkdir: 21, cd-repo: 6, touch: 13, uv-sync: 1, echo-append: 1, uv-add: 14, npm-install: 6, copy: 1, bicep-build: 1)",
      "command lines skipped: 332 (not on the allowlist: 319, a quoted command: 8, a folder the rebuild doesn't follow: 1, inside cd a folder: 3, the end of cd a folder: 1)",
      "command fences never read: 149 (break-it steps: 120, notes: 28, outside the steps: 1, Python snippets: 0)",
      "stated counts: 65",
    ]);
  });

  it("replays all 14 uv add lines, the 1 uv sync and all 6 npm install lines, each in the right repo", () => {
    const installs = of("run").filter((run) => ["uv-add", "uv-sync", "npm-install"].includes(run.action.kind));
    expect(installs.map((run) => `${run.lessonId} ${run.repo}: ${run.text}`)).toEqual([
      "setup rookery: uv sync",
      "l1 rookery: uv add --dev ruff",
      "d1 rookery: uv add pymongo",
      "d2 rookery: uv add valkey",
      "t0 rookery-ts: npm install zod@^4",
      "t0 rookery-ts: npm install -D typescript@^7 vitest@^5 @types/node@24",
      "b4 rookery-ts: npm install @nestjs/common@^12 @nestjs/core@^12 @nestjs/platform-express@^12 reflect-metadata rxjs",
      "b4 rookery-ts: npm install -D supertest @types/supertest @types/express",
      'c1 rookery: uv add "anthropic>=2.19,<3"',
      "c1 rookery-ts: npm install @anthropic-ai/sdk@^1.19",
      'c6 rookery: uv add "mcp>=2.3,<3"',
      'c8 rookery: uv add "claude-agent-sdk>=0.2.190,<0.3"',
      "c8 rookery-ts: npm install @anthropic-ai/claude-agent-sdk@^0.3",
      'c10 rookery: uv add "anthropic[bedrock]>=2.19,<3"',
      'c11 rookery: uv add "anthropic[vertex]>=2.19,<3"',
      'c12 rookery: uv add "psycopg[binary]>=3.3,<4"',
      'w0 rookery: uv add "boto3>=1.45,<2" strands-agents bedrock-agentcore',
      "w0 rookery: uv add --dev pyyaml types-PyYAML ruff",
      'f0 rookery: uv add "openai>=3.77,<4" "azure-identity>=1.27,<2" "azure-search-documents>=12.1,<13" "agent-framework-core>=1.29,<2" "agent-framework-openai>=1.19,<2" "pyjwt[crypto]>=2.15,<3" "opentelemetry-sdk>=1.45,<2"',
      "f0 rookery: uv add --dev types-requests",
      'g0 rookery: uv add "google-genai>=3.12,<4" "google-adk>=2.17,<3" "google-cloud-modelarmor>=0.7.5,<0.8"',
    ]);
  });

  it("never replays a line that starts a container, a model host, a cloud CLI, git or a server", () => {
    const replayed = of("run").map((run) => run.text);
    expect(replayed.filter((text) => /\b(?:docker|ollama|aws|gcloud|claude|git|curl|rm|export|python|pytest|sudo)\b/.test(text.split(" ")[0] ?? ""))).toEqual([]);
    expect(replayed.filter((text) => text.startsWith("az "))).toEqual(["az bicep build --file infra/azure/main.bicep --outfile infra/azure/main.json"]);
    expect(new Set(of("run").map((run) => run.action.kind))).toEqual(new Set(["mkdir", "cd-repo", "touch", "uv-sync", "echo-append", "uv-add", "npm-install", "copy", "bicep-build"]));
  });

  it("writes every reference file once per time a lesson shows it, and server/model/factory.py 7 times", () => {
    const writes = of("write");
    expect(writes).toHaveLength(course.expected.files);
    expect(new Set(writes.map((write) => write.fileId)).size).toBe(247);
    expect(writes.filter((write) => write.repo === "rookery" && write.path === "server/model/factory.py").map((write) => write.lessonId)).toEqual(["m5", "l2", "c1", "c10", "c11", "f1", "g1"]);
    expect(writes.filter((write) => write.append).map((write) => `${write.fileId} ${write.repo}/${write.path}`)).toEqual(["f-w0-1 rookery/pyproject.toml"]);
  });

  it("routes the 6 TypeScript files of the Python lessons c1 and c8 into the TypeScript repo, without the repo folder in the path", () => {
    const crossed = of("write").filter((write) => write.repo === "rookery-ts" && ["c1", "c8"].includes(write.lessonId));
    expect(crossed.map((write) => `${write.lessonId} ${write.path}`)).toEqual(["c1 test/c1.test.ts", "c1 src/model/claude.ts", "c1 src/model/factory.ts", "c8 test/c8.test.ts", "c8 src/claude/agentSdk.ts", "c8 src/claude/ask.ts"]);
    expect(of("write").filter((write) => write.path.startsWith("rookery"))).toEqual([]);
    expect(of("typescript-check").map((check) => check.lessonId)).toEqual(["c1", "c8"]);
  });

  it("holds no reference file whose code ends in 2 newlines, so each written file ends in exactly 1", () => {
    expect(of("write").filter((write) => write.code.endsWith("\n\n")).map((write) => write.fileId)).toEqual([]);
    expect(of("write").filter((write) => write.code === "")).toEqual([]);
  });

  it("checks 1 stated count after each lesson, and finds the test file of all 31 single-file counts", () => {
    const counts = of("count");
    expect(counts.map((count) => count.lessonId)).toEqual(lessonIds);
    const files = counts.filter((count) => count.kind === "python-file");
    expect(files).toHaveLength(31);
    expect(files.filter((count) => count.testFile !== null && new RegExp(`^tests/test_${count.lessonId}_[a-z_]+\\.py$`).test(count.testFile))).toHaveLength(31);
    expect(counts.filter((count) => count.kind !== "python-file" && count.testFile !== null)).toEqual([]);
  });

  it("reads the finished tree's totals from the tested page: 342 passed and 3 skipped, and 39 passed", () => {
    expect(expectedTotals(course, statedCounts(course))).toEqual({ python: { passed: 342, skipped: 3 }, typescript: { passed: 39, skipped: 0 } });
  });

  it("knows what the lessons install: 23 Python packages, 6 for development, and 8 and 6 npm packages", () => {
    const { python, typescript } = lessonDependencies(plan);
    expect([...python.main.keys()].sort()).toEqual([
      "agent-framework-core", "agent-framework-openai", "anthropic", "azure-identity", "azure-search-documents", "bedrock-agentcore", "boto3", "claude-agent-sdk", "fastapi",
      "google-adk", "google-cloud-modelarmor", "google-genai", "httpx", "mcp", "openai", "opentelemetry-sdk", "psycopg", "pydantic", "pyjwt", "pymongo", "strands-agents", "uvicorn", "valkey",
    ]);
    expect([...python.dev.keys()].sort()).toEqual(["mypy", "pytest", "pyyaml", "ruff", "types-pyyaml", "types-requests"]);
    expect(python.main.get("anthropic")).toEqual({ extras: ["bedrock", "vertex"], specifier: ">=2.19,<3" });
    expect(python.main.get("psycopg")).toEqual({ extras: ["binary"], specifier: ">=3.3,<4" });
    expect(python.appended).toHaveLength(1);
    expect(typescript.dependencies).toEqual(["@anthropic-ai/claude-agent-sdk", "@anthropic-ai/sdk", "@nestjs/common", "@nestjs/core", "@nestjs/platform-express", "reflect-metadata", "rxjs", "zod"]);
    expect(typescript.devDependencies).toEqual(["@types/express", "@types/node", "@types/supertest", "supertest", "typescript", "vitest"]);
  });
});

describe("a lesson-by-lesson run over the real course, with stand-in tools", () => {
  /** Every test run answers with the count its lesson states, so this checks the replay and the order of commands. */
  const pending = plan.actions.filter((action) => action.type === "count" || action.type === "typescript-check");
  let compiled = 0;
  const workspace = tempWorkspace();
  const { commands, calls } = fakeCommands(workspace, (call, line): RunResult | undefined => {
    if (line.startsWith("bicep build")) {
      compiled += 1;
      writeFileSync(join(call.cwd, "infra/azure/main.json"), "{}");
      return undefined;
    }
    if (line === "npm run check" || !/^(?:uv run pytest|npm test)/.test(line)) return undefined;
    const next = pending.shift();
    if (next?.type === "typescript-check") return ok("      Tests  36 passed (36)");
    if (next?.kind === "typescript-suite") return ok(`      Tests  ${next.passed} passed (${next.passed})`);
    return ok(`${next?.passed} passed${next?.skipped ? `, ${next.skipped} skipped` : ""} in 1.00s`);
  });
  const rows = runLessons({ plan, workspace, commands, repos: { python: true, typescript: true }, log: () => {} });
  const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true, recursive: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1)).sort();

  it("matches all 65 stated counts and passes the 2 extra TypeScript checks", async () => {
    const found = await rows;
    expect(found.filter((row) => row.stated !== "none stated" && row.stated !== "clean").map((row) => row.lesson)).toEqual(lessonIds);
    expect(found.filter((row) => row.stated === "none stated" || row.stated === "clean").map((row) => `${row.lesson} ${row.what}`)).toEqual(["c1 npm run check", "c1 npm test", "c8 npm run check", "c8 npm test"]);
    expect(found.filter((row) => row.ok !== true)).toEqual([]);
    expect(pending).toEqual([]);
  });

  it("starts only uv, npm and the Bicep CLI: 15 installs for Python, 6 for TypeScript, 58 pytest runs, 9 vitest runs, 2 type checks and 1 compile", async () => {
    await rows;
    const lines = calls.map(shown);
    const count = (pattern: RegExp): number => lines.filter((line) => pattern.test(line)).length;
    expect([count(/^uv (?:add|sync)/), count(/^npm install/), count(/^uv run pytest -q$/), count(/^uv run pytest tests\//), count(/^npm test$/), count(/^npm run check$/), count(/^bicep build/)]).toEqual([15, 6, 27, 31, 9, 2, 1]);
    expect(lines).toHaveLength(15 + 6 + 27 + 31 + 9 + 2 + 1);
    expect(compiled).toBe(1);
    expect(new Set(calls.map((call) => call.cwd))).toEqual(new Set([workspace.repo("rookery"), workspace.repo("rookery-ts")]));
  });

  it("leaves 2 trees: every file inside the workspace, the last version of each, each ending in 1 newline", async () => {
    await rows;
    const python = files(workspace.repo("rookery"));
    const typescript = files(workspace.repo("rookery-ts"));
    expect(readdirSync(workspace.root).sort()).toEqual(["rookery", "rookery-ts"]);
    const shown = (repo: string): number => new Set(of("write").filter((write) => write.repo === repo).map((write) => write.path)).size;
    // The reference files, 14 empty __init__.py files and the compiled template.
    expect([shown("rookery"), python.length]).toEqual([188, 188 + 14 + 1]);
    expect(python.filter((path) => path.endsWith("__init__.py"))).toHaveLength(14);
    // The reference files and the 3 copied eval files.
    expect([shown("rookery-ts"), typescript.length]).toEqual([47, 47 + 3]);
    const read = (repo: string, path: string): string => readFileSync(join(workspace.repo(repo), path), "utf8");
    for (const [repo, paths] of [["rookery", python], ["rookery-ts", typescript]] as const) {
      const odd = paths.filter((path) => !path.endsWith("__init__.py") && path !== "infra/azure/main.json" && !/[^\n]\n$/.test(read(repo, path)));
      expect(odd).toEqual([]);
    }
    const last = of("write").filter((write) => write.path === "server/model/factory.py").at(-1);
    expect(last?.lessonId).toBe("g1");
    expect(read("rookery", "server/model/factory.py")).toBe(`${last?.code.replace(/\n$/, "")}\n`);
  });

  it("copies the 3 eval files, appends to pyproject.toml and .gitignore, and makes the hook folder", async () => {
    await rows;
    const read = (repo: string, path: string): string => readFileSync(join(workspace.repo(repo), path), "utf8");
    for (const name of ["cases.json", "hard.json", "meaning.json"]) expect(read("rookery-ts", `evals/${name}`)).toBe(read("rookery", `evals/${name}`));
    expect(read("rookery", "pyproject.toml").endsWith('[[tool.mypy.overrides]]\nmodule = ["boto3", "boto3.*", "botocore", "botocore.*"]\nignore_missing_imports = true\n')).toBe(true);
    expect(read("rookery", "pyproject.toml").startsWith('[project]\nname = "rookery"\n')).toBe(true);
    expect(read("rookery", ".gitignore").endsWith("\nresults/\n")).toBe(true);
    expect(existsSync(join(workspace.repo("rookery"), ".claude/hooks/protect_gate.py"))).toBe(true);
    expect(existsSync(join(workspace.repo("rookery"), ".git"))).toBe(false);
  });
});
