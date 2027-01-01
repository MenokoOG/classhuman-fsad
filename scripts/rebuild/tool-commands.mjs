// The programs the rebuild starts, each as a fixed argument list. Nothing
// here is built from lesson text except package specs and paths that the
// allowlist already checked.
import { RebuildError } from "./errors.mjs";
import { LIMITS, run } from "./run.mjs";
import { bicepEnv } from "./tools.mjs";
import { confine } from "./workspace.mjs";

const TAIL_LINES = 40;
/** A package a lesson installs never runs an install script of its own. The lesson packages pass their checks and tests without one. */
const NO_SCRIPTS = "--ignore-scripts";
const tail = (result) => `${result.stdout}\n${result.stderr}`.trim().split("\n").slice(-TAIL_LINES).join("\n");

/**
 * @param {{ workspace: ReturnType<typeof import("./workspace.mjs").createWorkspace>, tools: Awaited<ReturnType<typeof import("./tools.mjs").prepareTools>>, exec?: typeof run, log: (line: string) => void }} options
 *   `exec` is the program runner. Tests pass their own.
 */
export function toolCommands({ workspace, tools, exec = run, log }) {
  const python = workspace.repo("rookery");
  const typescript = workspace.repo("rookery-ts");

  /** Run one program. A program that passes its time limit ends the whole run. */
  async function call(label, file, args, cwd, timeoutMs, env = tools.env) {
    const result = await exec(file, args, { cwd, env, timeoutMs });
    log(`ran    ${label} (exit ${result.code ?? "none"}, ${(result.ms / 1000).toFixed(1)} s)`);
    if (result.timedOut) throw new RebuildError(`"${label}" passed its time limit of ${timeoutMs / 1000} s and was killed`);
    return { ...result, label };
  }

  /** Run one program that has to succeed for the run to mean anything. */
  async function must(label, file, args, cwd, timeoutMs, env) {
    const result = await call(label, file, args, cwd, timeoutMs, env);
    if (result.code !== 0) throw new RebuildError(`"${label}" failed (${result.failure ?? `exit code ${result.code}`}):\n${tail(result)}`);
    return result;
  }

  const dev = (flag, on) => (on ? [flag] : []);
  const npm = (args) => must(`npm ${args.join(" ")}`, tools.npm, args, typescript, LIMITS.installMs);
  return {
    uvAdd: (isDev, specs) => must(`uv add ${[...dev("--dev", isDev), ...specs].join(" ")}`, tools.uv, ["add", ...dev("--dev", isDev), ...specs], python, LIMITS.installMs),
    uvSync: (locked) => must(`uv sync${locked ? " --locked" : ""}`, tools.uv, ["sync", ...dev("--locked", locked)], python, LIMITS.installMs),
    npmInstall: (isDev, specs) => npm(["install", NO_SCRIPTS, ...dev("-D", isDev), ...specs]),
    npmCi: () => npm(["ci", NO_SCRIPTS]),
    /** The Bicep CLI alone stands in for `az bicep build`. Both paths stay inside the repo. */
    bicepBuild(repo, file, outfile) {
      const cwd = workspace.repo(repo);
      confine(cwd, file);
      confine(cwd, outfile);
      return must(`bicep build ${file} --outfile ${outfile}`, tools.bicep, ["build", file, "--outfile", outfile], cwd, LIMITS.bicepMs, bicepEnv(tools.env));
    },
    /** The whole Python suite, or 1 test file of it. */
    pytest: (testFile) => call(`uv run pytest ${testFile === null ? "" : `${testFile} `}-q`, tools.uv, ["run", "pytest", ...(testFile === null ? [] : [testFile]), "-q"], python, LIMITS.testMs),
    npmCheck: () => call("npm run check", tools.npm, ["run", "check"], typescript, LIMITS.checkMs),
    npmTest: () => call("npm test", tools.npm, ["test"], typescript, LIMITS.testMs),
    tail,
  };
}
