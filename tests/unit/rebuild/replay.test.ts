import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanUp, exited, fakeCommands, shown, tempWorkspace } from "./support/fakes";
import type { Commands, Workspace } from "./support/fakes";

interface Context { workspace: Workspace; commands: Commands; installs: boolean; repos: { python: boolean; typescript: boolean }; log: (line: string) => void }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Replay { applyAction(action: Record<string, unknown>, context: Context): Promise<void> }

// Loaded by URL because the project does not type-check JavaScript files.
const { applyAction } = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/replay.mjs", import.meta.url).href)) as Replay;

afterEach(cleanUp);

const at = { lessonId: "a", stepId: "a-s1" };
const run = (repo: string, text: string, action: Record<string, unknown>): Record<string, unknown> => ({ type: "run", ...at, repo, text, action });

function setUp(options: { installs?: boolean; python?: boolean; typescript?: boolean } = {}, answer?: Parameters<typeof fakeCommands>[1]) {
  const workspace = tempWorkspace();
  const { commands, calls } = fakeCommands(workspace, answer);
  const logged: string[] = [];
  const context: Context = { workspace, commands, installs: options.installs ?? false, repos: { python: options.python ?? true, typescript: options.typescript ?? true }, log: (line) => logged.push(line) };
  const read = (repo: string, path: string): string => readFileSync(join(workspace.repo(repo), path), "utf8");
  return { workspace, context, calls, logged, read };
}

describe("applyAction: files", () => {
  it("writes a reference file with 1 final newline, and logs it", async () => {
    const { context, read, logged } = setUp();
    await applyAction({ type: "write", ...at, fileId: "f-a-1", repo: "rookery", path: "server/a.py", append: false, code: "x = 1" }, context);
    expect(read("rookery", "server/a.py")).toBe("x = 1\n");
    expect(logged).toEqual(["write  [a a-s1] rookery/server/a.py (f-a-1)"]);
  });

  it("appends when the file says so", async () => {
    const { context, read } = setUp();
    await applyAction({ type: "write", ...at, fileId: "f-a-1", repo: "rookery", path: "p.toml", append: false, code: "[project]" }, context);
    await applyAction({ type: "write", ...at, fileId: "f-a-2", repo: "rookery", path: "p.toml", append: true, code: "[tool]\n" }, context);
    expect(read("rookery", "p.toml")).toBe("[project]\n[tool]\n");
  });

  it("refuses a content path that leaves the workspace", async () => {
    const { context, workspace } = setUp();
    await expect(applyAction({ type: "write", ...at, fileId: "f-a-1", repo: "rookery", path: "../../escape.py", append: false, code: "x" }, context)).rejects.toMatchObject({ exitCode: 2 });
    expect(existsSync(join(workspace.root, "..", "escape.py"))).toBe(false);
  });
});

describe("applyAction: commands that only touch files", () => {
  it("makes folders, touches files, appends a line and copies a folder, with no program started", async () => {
    const { context, read, calls, logged } = setUp();
    await applyAction(run("rookery", "mkdir -p evals ~/dev/rookery-ts/src", { kind: "mkdir", places: [{ repo: "rookery", path: "evals" }, { repo: "rookery-ts", path: "src" }] }), context);
    await applyAction(run("rookery", "touch evals/__init__.py", { kind: "touch", places: [{ repo: "rookery", path: "evals/__init__.py" }] }), context);
    await applyAction(run("rookery", 'echo "results/" >> .gitignore', { kind: "echo-append", text: "results/", file: ".gitignore" }), context);
    await applyAction(run("rookery-ts", "cp -r ../rookery/evals .", { kind: "copy", from: "evals" }), context);
    await applyAction(run("rookery-ts", "cd ~/dev/rookery-ts", { kind: "cd-repo", repo: "rookery-ts" }), context);
    expect(read("rookery", "evals/__init__.py")).toBe("");
    expect(read("rookery", ".gitignore")).toBe("results/\n");
    expect(read("rookery-ts", "evals/__init__.py")).toBe("");
    expect(existsSync(join(context.workspace.repo("rookery-ts"), "src"))).toBe(true);
    expect(calls).toEqual([]);
    expect(logged.at(-1)).toBe("replay [a a-s1] (rookery-ts) cd ~/dev/rookery-ts");
  });

  it("logs a skipped line and does nothing else", async () => {
    const { context, logged, calls } = setUp();
    await applyAction({ type: "skip", ...at, text: "docker compose up", reason: "not on the allowlist" }, context);
    expect(logged).toEqual(["skip   [a a-s1] docker compose up (not on the allowlist)"]);
    expect(calls).toEqual([]);
  });
});

describe("applyAction: installs", () => {
  const installs = [
    run("rookery", "uv sync", { kind: "uv-sync" }),
    run("rookery", 'uv add --dev "ruff"', { kind: "uv-add", dev: true, specs: ["ruff"] }),
    run("rookery-ts", "npm install zod@^4", { kind: "npm-install", dev: false, specs: ["zod@^4"] }),
  ];

  it("only records them when the mode installs from the lock files", async () => {
    const { context, calls, logged } = setUp({ installs: false });
    for (const action of installs) await applyAction(action, context);
    expect(calls).toEqual([]);
    expect(logged).toEqual(["record [a a-s1] (rookery) uv sync", 'record [a a-s1] (rookery) uv add --dev "ruff"', "record [a a-s1] (rookery-ts) npm install zod@^4"]);
  });

  it("runs them as written in the lesson-by-lesson mode", async () => {
    const { context, calls, logged } = setUp({ installs: true });
    for (const action of installs) await applyAction(action, context);
    expect(calls.map(shown)).toEqual(["uv sync", "uv add --dev ruff", "npm install --ignore-scripts zod@^4"]);
    expect(logged.filter((line) => line.startsWith("replay"))).toHaveLength(3);
  });

  it("leaves out the installs of a repo that wasn't chosen", async () => {
    const python = setUp({ installs: true, typescript: false });
    for (const action of installs) await applyAction(action, python.context);
    expect(python.calls.map(shown)).toEqual(["uv sync", "uv add --dev ruff"]);
    const typescript = setUp({ installs: true, python: false });
    for (const action of installs) await applyAction(action, typescript.context);
    expect(typescript.calls.map(shown)).toEqual(["npm install --ignore-scripts zod@^4"]);
    expect(typescript.logged[0]).toBe("record [a a-s1] (rookery) uv sync");
  });

  it("stops the run when an install fails, and names the lesson, the step and the line", async () => {
    const { context } = setUp({ installs: true }, () => exited(1, "", "No solution found"));
    await expect(applyAction(installs[1] ?? {}, context)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(/^a, step a-s1: "uv add --dev "ruff"": "uv add --dev ruff" failed \(exit code 1\):\nNo solution found$/) as unknown });
  });
});

describe("applyAction: the Bicep compile", () => {
  const compile = run("rookery", "az bicep build --file infra/azure/main.bicep --outfile infra/azure/main.json", { kind: "bicep-build", file: "infra/azure/main.bicep", outfile: "infra/azure/main.json" });

  it("runs in every mode, whatever repo was chosen, through the pinned binary and never through az", async () => {
    for (const options of [{ installs: false }, { installs: true }, { installs: false, python: false }]) {
      const { context, calls } = setUp(options);
      await applyAction(compile, context);
      expect(calls.map(shown)).toEqual(["bicep build infra/azure/main.bicep --outfile infra/azure/main.json"]);
      expect(calls[0]?.cwd).toBe(context.workspace.repo("rookery"));
    }
  });

  it("stops the run when the compile fails", async () => {
    const { context } = setUp({}, () => exited(1, "", "Error BCP018"));
    await expect(applyAction(compile, context)).rejects.toMatchObject({ exitCode: 2, message: expect.stringContaining("Error BCP018") as unknown });
  });
});

describe("applyAction: what it won't take", () => {
  it("refuses an action kind it doesn't know, and the actions that belong to a mode", async () => {
    const { context } = setUp();
    await expect(applyAction(run("rookery", "rm -rf x", { kind: "remove" }), context)).rejects.toThrow(/no way to replay a "remove" action/);
    await expect(applyAction({ type: "count", ...at }, context)).rejects.toThrow(/a "count" action can't be replayed/);
  });

  it("names the lesson, the step and the file when a path leaves the workspace or a folder is in the way, with exit code 2", async () => {
    const { context } = setUp();
    const write = (path: string): Record<string, unknown> => ({ type: "write", ...at, fileId: "f-x-1", repo: "rookery", path, append: false, code: "x" });
    await expect(applyAction(write("../escape.py"), context)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(/^\w+, step [\w-]+: file f-x-1: a path that could leave/) as unknown });
    await applyAction(write("server/a.py"), context);
    await expect(applyAction(write("server"), context)).rejects.toMatchObject({ name: "RebuildError", exitCode: 2, message: expect.stringMatching(/file f-x-1: EISDIR/) as unknown });
    await expect(applyAction(write("server/a.py/b.py"), context)).rejects.toMatchObject({ name: "RebuildError", exitCode: 2 });
  });

  it("passes on an error that isn't the rebuild's own", async () => {
    const { context } = setUp();
    const broken = { ...context, commands: { ...context.commands, bicepBuild: () => Promise.reject(new TypeError("a bug")) } };
    await expect(applyAction(run("rookery", "az bicep build", { kind: "bicep-build", file: "a.bicep", outfile: "a.json" }), broken)).rejects.toThrow(TypeError);
  });
});
