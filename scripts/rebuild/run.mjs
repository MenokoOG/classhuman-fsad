// Run one program for the rebuild: no shell, only the environment it is
// handed, a time limit, and both output streams captured.
import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Time limits per command, in milliseconds. They're the same in every mode, and nothing is tried twice. */
export const LIMITS = Object.freeze({ installMs: 300_000, testMs: 480_000, checkMs: 180_000, bicepMs: 60_000, toolMs: 60_000 });

const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;

/**
 * The whole environment of a child process. Nothing else passes through, so
 * no cloud key and no model host of the person running the rebuild can reach a test.
 *
 * @param {{ path: string, home: string, python: string }} options `home` is the run's own temp folder. `python` is the pinned interpreter.
 * @returns {Record<string, string>}
 */
export function childEnv({ path, home, python }) {
  return {
    PATH: path,
    HOME: home,
    LANG: "C.UTF-8",
    UV_CACHE_DIR: join(home, ".cache", "uv"),
    UV_PYTHON: python,
    npm_config_cache: join(home, ".npm"),
    CI: "1",
  };
}

/** The parent of each running process, read from /proc. Empty where there is no /proc. */
function parents() {
  const found = new Map();
  let entries = [];
  try {
    entries = readdirSync("/proc");
  } catch {
    return found;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      // The name in brackets may hold spaces and brackets, so read from the last one.
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      found.set(Number(entry), Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]));
    } catch {
      // The process ended while we were reading.
    }
  }
  return found;
}

/** Kill a process and every process it started, deepest first. Only descendants of `pid` are touched. */
function killTree(pid) {
  const parentOf = parents();
  const tree = [pid];
  for (let at = 0; at < tree.length; at += 1) {
    for (const [child, parent] of parentOf) if (parent === tree[at]) tree.push(child);
  }
  for (const each of tree.reverse()) {
    try {
      process.kill(each, "SIGKILL");
    } catch {
      // Already gone.
    }
  }
}

/**
 * Run a program and wait for it. The arguments go to the program as
 * written: there is no shell, so no quoting, expansion or redirect happens.
 * A program that passes its time limit is killed with everything it started.
 *
 * @param {string} file The program: a path, or a name found on `env.PATH`.
 * @param {readonly string[]} args
 * @param {{ cwd: string, env: Record<string, string>, timeoutMs: number }} options
 * @returns {Promise<{ code: number | null, stdout: string, stderr: string, timedOut: boolean, ms: number, failure: string | null }>}
 *   `code` is null when the program was killed or never started, and `failure` then says why.
 */
export function run(file, args, { cwd, env, timeoutMs }) {
  return new Promise((resolve) => {
    const started = Date.now();
    let timedOut = false;
    let timer;
    const child = execFile(file, [...args], { cwd, env, shell: false, encoding: "utf8", maxBuffer: MAX_OUTPUT_BYTES }, (error, stdout, stderr) => {
      clearTimeout(timer);
      const code = error ? (typeof error.code === "number" ? error.code : null) : 0;
      const failure = code === null ? (timedOut ? `passed its time limit of ${timeoutMs / 1000} s` : String(error?.message ?? "ended without an exit code")) : null;
      resolve({ code, stdout, stderr, timedOut, ms: Date.now() - started, failure });
    });
    timer = setTimeout(() => {
      timedOut = true;
      if (child.pid !== undefined) killTree(child.pid);
    }, timeoutMs);
    child.stdin?.end();
  });
}
