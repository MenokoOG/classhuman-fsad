import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface RunResult { readonly code: number | null; readonly stdout: string; readonly stderr: string; readonly timedOut: boolean; readonly ms: number; readonly failure: string | null }
export interface Call { readonly file: string; readonly args: readonly string[]; readonly cwd: string; readonly env: Record<string, string>; readonly timeoutMs: number }
export type Exec = (file: string, args: readonly string[], options: { cwd: string; env: Record<string, string>; timeoutMs: number }) => Promise<RunResult>;
export interface Workspace { readonly root: string; readonly home: string; repo(name: string): string; remove(): void }
export interface Tools { readonly uv: string; readonly python: string; readonly bicep: string; readonly node: string; readonly npm: string; readonly env: Record<string, string>; readonly versions: Record<string, string> }
export interface Row { readonly lesson: string; readonly what: string; readonly stated: string; readonly real: string; readonly ok: boolean | null; readonly seconds: number | null; readonly detail: string | null }

/** The scripts' exports. They are plain JavaScript, so their shape is written down here. */
export interface WorkspaceModule { createWorkspace(base?: string): Workspace }
export interface Commands {
  uvAdd(dev: boolean, specs: readonly string[]): Promise<RunResult>;
  uvSync(locked: boolean): Promise<RunResult>;
  npmInstall(dev: boolean, specs: readonly string[]): Promise<RunResult>;
  npmCi(): Promise<RunResult>;
  bicepBuild(repo: string, file: string, outfile: string): Promise<RunResult>;
  pytest(testFile: string | null): Promise<RunResult & { label: string }>;
  npmCheck(): Promise<RunResult & { label: string }>;
  npmTest(): Promise<RunResult & { label: string }>;
  tail(result: RunResult): string;
}
export interface ToolCommandsModule { toolCommands(options: { workspace: Workspace; tools: Tools; exec?: Exec; log: (line: string) => void }): Commands }

// Loaded by URL because the project does not type-check JavaScript files.
const workspaceModule = (await import(/* @vite-ignore */ new URL("../../../../scripts/rebuild/workspace.mjs", import.meta.url).href)) as WorkspaceModule;
const commandsModule = (await import(/* @vite-ignore */ new URL("../../../../scripts/rebuild/tool-commands.mjs", import.meta.url).href)) as ToolCommandsModule;

/** Stand-in tools: paths that are never started, because every test passes its own runner. */
export const TOOLS: Tools = {
  uv: "/fake/tools/uv/uv",
  python: "/fake/tools/python/bin/python3.13",
  bicep: "/fake/tools/bicep/bicep",
  node: "/fake/node/bin/node",
  npm: "/fake/node/bin/npm",
  env: { PATH: "/fake/tools/uv:/fake/node/bin:/usr/bin", HOME: "/fake/home", LANG: "C.UTF-8", UV_CACHE_DIR: "/fake/home/.cache/uv", UV_PYTHON: "/fake/tools/python/bin/python3.13", npm_config_cache: "/fake/home/.npm", CI: "1" },
  versions: { node: "24.0.0", uv: "1.2.3", python: "3.13.99", bicep: "0.9.1", npm: "11.0.0" },
};

const made: string[] = [];

/** A real workspace in a fresh temp folder. Call `cleanUp` after each test. */
export function tempWorkspace(): Workspace {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "rebuild-test-")));
  made.push(base);
  return workspaceModule.createWorkspace(base);
}

/** A fresh temp folder that `cleanUp` removes. */
export function tempFolder(): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "rebuild-test-")));
  made.push(folder);
  return folder;
}

export function cleanUp(): void {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
}

export const ok = (stdout = ""): RunResult => ({ code: 0, stdout, stderr: "", timedOut: false, ms: 1500, failure: null });
export const exited = (code: number, stdout = "", stderr = ""): RunResult => ({ code, stdout, stderr, timedOut: false, ms: 1500, failure: null });
export const killed: RunResult = { code: null, stdout: "", stderr: "", timedOut: true, ms: 1000, failure: "passed its time limit of 1 s" };

/** A short form of a call: the tool's name, then its arguments. */
export const shown = (call: Call): string => `${call.file.split("/").at(-1)} ${call.args.join(" ")}`;

/**
 * A program runner that starts nothing. `answer` decides what each call
 * returns. With no answer, the call succeeds and prints nothing.
 */
export function fakeExec(answer: (call: Call, shown: string) => RunResult | undefined | void = () => undefined): { exec: Exec; calls: Call[] } {
  const calls: Call[] = [];
  const exec: Exec = async (file, args, options) => {
    const call = { file, args: [...args], ...options };
    calls.push(call);
    return answer(call, shown(call)) ?? ok();
  };
  return { exec, calls };
}

/** The tool commands over a fake runner, with every log line kept. */
export function fakeCommands(workspace: Workspace, answer?: Parameters<typeof fakeExec>[0]): { commands: Commands; calls: Call[]; logged: string[] } {
  const { exec, calls } = fakeExec(answer);
  const logged: string[] = [];
  return { commands: commandsModule.toolCommands({ workspace, tools: TOOLS, exec, log: (line) => logged.push(line) }), calls, logged };
}
