// Lesson-by-lesson mode: replay 1 lesson at a time with the installs really
// running, and after each lesson run the test it states a count for. A
// count that differs is recorded and the run goes on, so 1 report shows
// every lesson.
import { leftOut, pythonRow, typescriptRows } from "./checks.mjs";
import { applyAction } from "./replay.mjs";

/**
 * @param {object} options
 * @param {ReturnType<typeof import("./plan.mjs").buildPlan>} options.plan
 * @param {ReturnType<typeof import("./workspace.mjs").createWorkspace>} options.workspace
 * @param {ReturnType<typeof import("./tool-commands.mjs").toolCommands>} options.commands
 * @param {{ python: boolean, typescript: boolean }} options.repos
 * @param {(line: string) => void} options.log
 * @returns {Promise<import("./checks.mjs").Row[]>}
 */
export async function runLessons({ plan, workspace, commands, repos, log }) {
  const context = { workspace, commands, installs: true, repos, log };
  const rows = [];
  const add = (found) => {
    for (const row of found) {
      rows.push(row);
      log(`count  [${row.lesson}] ${row.what}: stated ${row.stated}, real ${row.real || "not run"}${row.ok === false ? " DIFFERS" : ""}`);
    }
  };
  for (const action of plan.actions) {
    if (action.type === "count" && action.kind === "typescript-suite") add(repos.typescript ? await typescriptRows(commands, action.lessonId, action, false, log) : [leftOut(action.lessonId, "npm test", action)]);
    else if (action.type === "count") add(repos.python ? [await pythonRow(commands, action.lessonId, action, log)] : [leftOut(action.lessonId, "pytest", action)]);
    // A lesson of the Python track that wrote TypeScript files and states no count for them.
    else if (action.type === "typescript-check") add(repos.typescript ? await typescriptRows(commands, action.lessonId, null, true, log) : [leftOut(action.lessonId, "npm test", null)]);
    else await applyAction(action, context);
  }
  return rows;
}
