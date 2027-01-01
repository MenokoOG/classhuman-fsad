// Run one program for the rebuild: no shell, only the environment it is
// handed, a time limit, and both output streams captured.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Time limits per command, in milliseconds. They're the same in every mode, and nothing is tried twice. */
export const LIMITS = Object.freeze({ installMs: 300_000, testMs: 480_000, checkMs: 180_000, bicepMs: 60_000, toolMs: 60_000 });

const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;
const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];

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

function kill(pid) {
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}

/**
 * Kill a program and what it started. Each program runs as the leader of a
 * process group of its own, so the group holds everything it started, also a
 * program whose own parent has ended. The walk down from `pid` adds any that
 * moved to another group. A program that left both ways can't be found here.
 */
function killTree(pid) {
  const parentOf = parents();
  const tree = [pid];
  for (let at = 0; at < tree.length; at += 1) {
    for (const [child, parent] of parentOf) if (parent === tree[at]) tree.push(child);
  }
  for (const each of tree.reverse()) kill(each);
  kill(-pid);
}

/** The programs running now. They sit in groups of their own, so a signal sent to the rebuild doesn't reach them by itself. */
const running = new Set();

/** The rebuild was told to stop: stop what it started, then end the way the signal would have ended it. */
function stopAll(signal) {
  for (const pid of running) killTree(pid);
  for (const each of STOP_SIGNALS) process.removeListener(each, stopAll);
  process.kill(process.pid, signal);
}

function track(pid) {
  if (running.size === 0) for (const signal of STOP_SIGNALS) process.on(signal, stopAll);
  running.add(pid);
}

function untrack(pid) {
  running.delete(pid);
  if (running.size === 0) for (const signal of STOP_SIGNALS) process.removeListener(signal, stopAll);
}

/**
 * Run a program and wait for it. The arguments go to the program as
 * written: there is no shell, so no quoting, expansion or redirect happens.
 * A program that passes its time limit is killed with everything it started,
 * and the run comes back at the limit whatever still holds its output open.
 *
 * @param {string} file The program: a path, or a name found on `env.PATH`.
 * @param {readonly string[]} args
 * @param {{ cwd: string, env: Record<string, string>, timeoutMs: number, maxOutputBytes?: number }} options
 * @returns {Promise<{ code: number | null, stdout: string, stderr: string, timedOut: boolean, ms: number, failure: string | null }>}
 *   `code` is null when the program was killed or never started, and `failure` then says why.
 */
export function run(file, args, { cwd, env, timeoutMs, maxOutputBytes = MAX_OUTPUT_BYTES }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const output = { stdout: [], stderr: [] };
    let bytes = 0;
    let done = false;
    const child = spawn(file, [...args], { cwd, env, shell: false, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const finish = (code, failure, timedOut = false) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (child.pid !== undefined) untrack(child.pid);
      resolve({ code, stdout: Buffer.concat(output.stdout).toString("utf8"), stderr: Buffer.concat(output.stderr).toString("utf8"), timedOut, ms: Date.now() - started, failure });
    };
    /** Kill the program, and let go of its output: a program that got away may hold it open for as long as it likes. */
    const stop = (failure, timedOut) => {
      if (child.pid !== undefined) killTree(child.pid);
      child.stdout.destroy();
      child.stderr.destroy();
      finish(null, failure, timedOut);
    };
    const timer = setTimeout(() => stop(`passed its time limit of ${timeoutMs / 1000} s`, true), timeoutMs);
    if (child.pid !== undefined) track(child.pid);
    for (const name of ["stdout", "stderr"]) {
      child[name].on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > maxOutputBytes) stop(`printed more than ${maxOutputBytes} bytes`, false);
        else if (!done) output[name].push(chunk);
      });
    }
    child.on("error", (error) => finish(null, String(error.message)));
    child.on("close", (code, signal) => finish(code, code === null ? `ended by ${signal ?? "a signal"}` : null));
  });
}
