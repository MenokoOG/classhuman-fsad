// Carry out one action of the plan in the workspace.
import { RebuildError } from "./errors.mjs";
import { describe } from "./report.mjs";
import { appendLine, copyFolder, makeFolder, touchFile, writeFile } from "./workspace.mjs";

/**
 * @typedef {object} ReplayContext
 * @property {ReturnType<typeof import("./workspace.mjs").createWorkspace>} workspace
 * @property {ReturnType<typeof import("./tool-commands.mjs").toolCommands>} commands
 * @property {boolean} installs True in the lesson-by-lesson mode: `uv add`, `uv sync` and `npm install` really run. False: they're only recorded.
 * @property {{ python: boolean, typescript: boolean }} repos Which repos get installs and test runs.
 * @property {(line: string) => void} log
 */

/** Carry out an allowed command. Installs run only when the mode and the chosen repos say so. */
async function runCommand({ repo, action }, { workspace, commands, installs, repos }) {
  switch (action.kind) {
    case "cd-repo":
      return "replay";
    case "mkdir":
      for (const place of action.places) makeFolder(workspace, place.repo, place.path);
      return "replay";
    case "touch":
      for (const place of action.places) touchFile(workspace, place.repo, place.path);
      return "replay";
    case "copy":
      copyFolder(workspace, "rookery", action.from, repo);
      return "replay";
    case "echo-append":
      appendLine(workspace, repo, action.file, action.text);
      return "replay";
    case "bicep-build":
      await commands.bicepBuild(repo, action.file, action.outfile);
      return "replay";
    case "uv-add":
      if (installs && repos.python) await commands.uvAdd(action.dev, action.specs);
      return installs && repos.python ? "replay" : "record";
    case "uv-sync":
      if (installs && repos.python) await commands.uvSync(false);
      return installs && repos.python ? "replay" : "record";
    case "npm-install":
      if (installs && repos.typescript) await commands.npmInstall(action.dev, action.specs);
      return installs && repos.typescript ? "replay" : "record";
    default:
      throw new RebuildError(`no way to replay a "${action.kind}" action`);
  }
}

/**
 * Carry out a write, an allowed command or a skip, and log it. Counts and
 * type checks belong to the mode that runs the tests, so they aren't taken here.
 *
 * @param {import("./plan.mjs").Action} action
 * @param {ReplayContext} context
 * @throws {RebuildError} when a path leaves the workspace, a file is missing, or a program fails.
 */
export async function applyAction(action, context) {
  if (action.type === "write") {
    writeFile(context.workspace, action.repo, action.path, action.code, action.append);
    context.log(describe(action));
  } else if (action.type === "skip") context.log(describe(action));
  else if (action.type === "run") {
    try {
      context.log(describe(action, await runCommand(action, context)));
    } catch (cause) {
      if (!(cause instanceof RebuildError)) throw cause;
      throw new RebuildError(`${action.lessonId}, step ${action.stepId}: "${action.text}": ${cause.message}`, cause.exitCode);
    }
  } else throw new RebuildError(`a "${action.type}" action can't be replayed`);
}
