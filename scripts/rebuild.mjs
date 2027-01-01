// Prove the lessons: replay the course's own content files into a temp
// tree outside every repo, and run the tests the lessons state.
//
// Usage:
//   node scripts/rebuild.mjs --install-tools
//   node scripts/rebuild.mjs --mode finished|lessons [--repo all|python|typescript] [--fresh] [--write-locks] [--keep]
//
// Exit code 0: every count matches. 1: a count or a test differs.
// 2: the run can't be trusted or can't go on (a tool, a path, a command, a time limit).
import { fileURLToPath } from "node:url";
// Node 24 strips types natively, so the site's own parser is imported as is.
import { ContentErrors } from "../src/content/content-errors.ts";
import { loadCourse } from "../src/content/load-course.ts";
import { statedCounts } from "../src/content/stated-counts.ts";
import { RebuildError } from "./rebuild/errors.mjs";
import { expectedTotals } from "./rebuild/expected.mjs";
import { runFinished } from "./rebuild/finished.mjs";
import { runLessons } from "./rebuild/lessons.mjs";
import { writeLocks } from "./rebuild/locks.mjs";
import { buildPlan } from "./rebuild/plan.mjs";
import { countsTable, planTotals } from "./rebuild/report.mjs";
import { toolCommands } from "./rebuild/tool-commands.mjs";
import { installTools, prepareTools } from "./rebuild/tools.mjs";
import { createWorkspace } from "./rebuild/workspace.mjs";
import { isInvokedDirectly } from "./smoke-check.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MODES = ["finished", "lessons"];
const REPO_CHOICES = ["all", "python", "typescript"];

/**
 * Read the command line.
 *
 * @param {readonly string[]} argv
 * @returns {{ installTools: boolean, mode: "finished" | "lessons", repo: "all" | "python" | "typescript", fresh: boolean, writeLocks: boolean, keep: boolean }}
 * @throws {RebuildError} on an unknown flag, a missing value, or flags that don't go together.
 */
export function parseArgs(argv) {
  const options = { installTools: false, mode: "finished", repo: "all", fresh: false, writeLocks: false, keep: false };
  const flags = { "--install-tools": "installTools", "--fresh": "fresh", "--write-locks": "writeLocks", "--keep": "keep" };
  const values = { "--mode": ["mode", MODES], "--repo": ["repo", REPO_CHOICES] };
  for (let at = 0; at < argv.length; at += 1) {
    const arg = argv[at] ?? "";
    if (Object.hasOwn(flags, arg)) options[flags[arg]] = true;
    else if (Object.hasOwn(values, arg)) {
      const [key, allowed] = values[arg];
      at += 1;
      if (!allowed.includes(argv[at])) throw new RebuildError(`${arg} takes one of: ${allowed.join(", ")}`);
      options[key] = argv[at];
    } else throw new RebuildError(`unknown argument: ${arg}`);
  }
  if (options.fresh && options.mode !== "finished") throw new RebuildError("--fresh goes with --mode finished");
  if (options.writeLocks && (options.mode !== "lessons" || options.repo !== "all")) throw new RebuildError("--write-locks goes with --mode lessons --repo all");
  return options;
}

/** Stop unless each lesson states exactly 1 test count. A lesson with none would go unchecked and the run would still end well. */
function assertOneCountEach(course, counts) {
  const wrong = course.stages.flatMap((stage) => stage.lessons).flatMap((lesson) => {
    const stated = counts.filter((count) => count.lessonId === lesson.id).length;
    return stated === 1 ? [] : [`${lesson.id} states ${stated}`];
  });
  if (wrong.length > 0) throw new RebuildError(`each lesson must state exactly 1 test count: ${wrong.join(", ")}`);
}

/** Replay, test and report. Returns the exit code. */
async function rebuild(root, options, log, deps) {
  const course = deps.loadCourse(root);
  const plan = buildPlan(course);
  const counts = statedCounts(course);
  assertOneCountEach(course, counts);
  const totals = expectedTotals(course, counts);
  const workspace = deps.createWorkspace();
  log(`rebuild: mode ${options.mode}${options.fresh ? " (fresh installs)" : ""}, repo ${options.repo}`);
  log(`rebuild: workspace ${workspace.root}, home ${workspace.home}`);
  try {
    const tools = await deps.prepareTools(root, workspace.home);
    log(`rebuild: tools ${Object.entries(tools.versions).map(([name, version]) => `${name} ${version}`).join(", ")}`);
    const commands = toolCommands({ workspace, tools, exec: deps.exec, log });
    const repos = { python: options.repo !== "typescript", typescript: options.repo !== "python" };
    const rows = options.mode === "lessons" ? await runLessons({ plan, workspace, commands, repos, log }) : await runFinished({ root, plan, totals, workspace, commands, repos, fresh: options.fresh, log });
    log("");
    for (const line of [...planTotals(plan), "", ...countsTable(rows)]) log(line);
    const differs = rows.filter((row) => row.ok === false);
    for (const row of differs) log(`\n${row.lesson}, ${row.what}: stated ${row.stated}, real ${row.real}\n${row.detail ?? ""}`);
    if (options.writeLocks && differs.length > 0) log("rebuild: rebuild/locks/ is unchanged, because a count differs");
    else if (options.writeLocks) {
      writeLocks(root, workspace);
      log("rebuild: the 4 lock files of this run are now in rebuild/locks/");
    }
    log(`\nrebuild: ${rows.filter((row) => row.ok === true).length} of ${rows.filter((row) => row.ok !== null).length} checks match${differs.length > 0 ? `, ${differs.length} differ` : ""}`);
    return differs.length > 0 ? 1 : 0;
  } finally {
    if (options.keep) log(`rebuild: kept ${workspace.root} and ${workspace.home}`);
    else workspace.remove();
  }
}

/**
 * @param {readonly string[]} argv The arguments after the script name.
 * @param {object} [overrides] Stand-ins for tests: `root`, `log`, `error`, and any of the functions in `deps` below.
 * @returns {Promise<number>} The exit code.
 */
export async function main(argv, overrides = {}) {
  const { root = ROOT, log = console.log, error = console.error, ...rest } = overrides;
  const deps = { loadCourse, createWorkspace, prepareTools, installTools, exec: undefined, ...rest };
  try {
    const options = parseArgs(argv);
    if (options.installTools) {
      await deps.installTools(root, { log });
      return 0;
    }
    return await rebuild(root, options, log, deps);
  } catch (cause) {
    if (cause instanceof RebuildError) {
      error(`rebuild: ${cause.message}`);
      return cause.exitCode;
    }
    if (cause instanceof ContentErrors) {
      error(`rebuild: the content doesn't load:\n${cause.message}`);
      return 2;
    }
    error(`rebuild: a fault in the script itself:\n${cause instanceof Error ? cause.stack : String(cause)}`);
    return 2;
  }
}

if (isInvokedDirectly(process.argv[1], import.meta.url)) process.exitCode = await main(process.argv.slice(2));
