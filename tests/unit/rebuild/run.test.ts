import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

interface RunResult { readonly code: number | null; readonly stdout: string; readonly stderr: string; readonly timedOut: boolean; readonly ms: number; readonly failure: string | null }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface Run {
  readonly LIMITS: { readonly installMs: number; readonly testMs: number; readonly checkMs: number; readonly bicepMs: number; readonly toolMs: number };
  childEnv(options: { path: string; home: string; python: string }): Record<string, string>;
  run(file: string, args: readonly string[], options: { cwd: string; env: Record<string, string>; timeoutMs: number }): Promise<RunResult>;
}

// Loaded by URL because the project does not type-check JavaScript files.
const runner = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/run.mjs", import.meta.url).href)) as Run;

let directory = "";
afterEach(() => rmSync(directory, { recursive: true, force: true }));

function home(): string {
  directory = mkdtempSync(join(tmpdir(), "rebuild-run-"));
  return directory;
}

const node = (code: string, cwd: string, env: Record<string, string> = {}, timeoutMs = 20_000): Promise<RunResult> => runner.run(process.execPath, ["-e", code], { cwd, env, timeoutMs });
const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe("childEnv", () => {
  it("holds exactly 7 names, and both caches sit under the run's own home", () => {
    expect(runner.childEnv({ path: "/tools:/usr/bin", home: "/tmp/h", python: "/tmp/h/python/bin/python3.13" })).toEqual({
      PATH: "/tools:/usr/bin",
      HOME: "/tmp/h",
      LANG: "C.UTF-8",
      UV_CACHE_DIR: "/tmp/h/.cache/uv",
      UV_PYTHON: "/tmp/h/python/bin/python3.13",
      npm_config_cache: "/tmp/h/.npm",
      CI: "1",
    });
  });
});

describe("the time limits", () => {
  it("are 5 minutes for an install, 8 for a test run, 3 for the type check and 1 for the Bicep compile and a tool check", () => {
    expect(runner.LIMITS).toEqual({ installMs: 300_000, testMs: 480_000, checkMs: 180_000, bicepMs: 60_000, toolMs: 60_000 });
  });
});

describe("run", () => {
  it("returns the exit code and both output streams", async () => {
    const result = await node('console.log("out"); console.error("err"); process.exit(3)', home());
    expect(result).toMatchObject({ code: 3, stdout: "out\n", stderr: "err\n", timedOut: false, failure: null });
    expect(result.ms).toBeGreaterThanOrEqual(0);
  });

  it("gives the child the environment it was handed and nothing from this process", async () => {
    process.env.FSAD_REBUILD_LEAK = "a cloud key";
    try {
      const result = await node("console.log(JSON.stringify(Object.keys(process.env).sort()))", home(), { ONLY: "this", PATH: "/usr/bin:/bin" });
      expect(JSON.parse(result.stdout)).toEqual(["ONLY", "PATH"]);
    } finally {
      delete process.env.FSAD_REBUILD_LEAK;
    }
  });

  it("runs in the folder it was given", async () => {
    const cwd = home();
    const result = await node("console.log(process.cwd())", cwd);
    expect(result.stdout.trim()).toBe(cwd);
  });

  it("passes every argument as written, so nothing reaches a shell", async () => {
    const odd = ["$(touch pwned)", "a; touch pwned", "`touch pwned`", "x > pwned", "*"];
    const cwd = home();
    const result = await runner.run(process.execPath, ["-e", "console.log(JSON.stringify(process.argv.slice(1)))", ...odd], { cwd, env: {}, timeoutMs: 20_000 });
    expect(JSON.parse(result.stdout)).toEqual(odd);
    expect((await node('console.log(require("node:fs").readdirSync(".").length)', cwd)).stdout.trim()).toBe("0");
  });

  it("closes the child's input, so a command that waits for typing ends", async () => {
    const result = await node('process.stdin.resume(); process.stdin.on("end", () => console.log("ended"))', home());
    expect(result).toMatchObject({ code: 0, stdout: "ended\n" });
  });

  it("kills a command that passes its time limit, and the programs that command started", async () => {
    const spawnChild = 'const c = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]); console.log(c.pid); setTimeout(() => {}, 60000)';
    const result = await node(spawnChild, home(), {}, 1_500);
    expect(result.timedOut).toBe(true);
    expect(result.code).toBeNull();
    const grandchild = Number(result.stdout.trim());
    expect(grandchild).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(isAlive(grandchild)).toBe(false);
  });

  it("reports a program that can't be started, with no exit code", async () => {
    const result = await runner.run(join(home(), "no-such-tool"), [], { cwd: directory, env: {}, timeoutMs: 5_000 });
    expect(result.code).toBeNull();
    expect(result.timedOut).toBe(false);
    expect(result.failure).toContain("ENOENT");
  });
});
