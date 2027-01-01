// Finished-tree mode: replay every lesson, install from the committed
// lock files, then run both suites once and compare with the totals the
// course states. This is the mode CI runs.
import { leftOut, pythonRow, typescriptRows } from "./checks.mjs";
import { applyLocks } from "./locks.mjs";
import { applyAction } from "./replay.mjs";

const LABEL = "finished tree";

/** Run every install line the lessons hold, in order, with today's package versions. */
async function installFresh(plan, commands, repos) {
  for (const { action } of plan.actions.filter((each) => each.type === "run")) {
    if (action.kind === "uv-add" && repos.python) await commands.uvAdd(action.dev, action.specs);
    if (action.kind === "npm-install" && repos.typescript) await commands.npmInstall(action.dev, action.specs);
  }
}

/**
 * @param {object} options
 * @param {string} options.root The repo root, where the lock files are.
 * @param {ReturnType<typeof import("./plan.mjs").buildPlan>} options.plan
 * @param {ReturnType<typeof import("./expected.mjs").expectedTotals>} options.totals
 * @param {ReturnType<typeof import("./workspace.mjs").createWorkspace>} options.workspace
 * @param {ReturnType<typeof import("./tool-commands.mjs").toolCommands>} options.commands
 * @param {{ python: boolean, typescript: boolean }} options.repos
 * @param {boolean} options.fresh Install from the lessons' own lines, not from the lock files.
 * @param {(line: string) => void} options.log
 * @returns {Promise<import("./checks.mjs").Row[]>}
 */
export async function runFinished({ root, plan, totals, workspace, commands, repos, fresh, log }) {
  const context = { workspace, commands, installs: false, repos, log };
  for (const action of plan.actions) if (action.type === "write" || action.type === "run" || action.type === "skip") await applyAction(action, context);

  if (fresh) await installFresh(plan, commands, repos);
  else {
    applyLocks(root, plan, workspace);
    log("locks  the 4 committed lock files fit the lessons and are in the workspace");
    if (repos.python) await commands.uvSync(true);
    if (repos.typescript) await commands.npmCi();
  }

  const python = repos.python ? [await pythonRow(commands, LABEL, totals.python, log)] : [leftOut(LABEL, "pytest, whole suite", totals.python)];
  const typescript = repos.typescript ? await typescriptRows(commands, LABEL, totals.typescript, true, log) : [leftOut(LABEL, "npm test", totals.typescript)];
  return [...python, ...typescript];
}
