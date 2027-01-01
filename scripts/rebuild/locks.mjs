// The 4 dependency files of the 2 lesson projects, as this repo commits
// them: under rebuild/locks/ with a .txt suffix, so a code host's dependency
// scanner doesn't read the lesson packages as this site's own. They come
// from a lesson-by-lesson run, and each finished-tree run checks that they
// still list what the lessons install before it uses them.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { RebuildError } from "./errors.mjs";
import { sourceFaults } from "./lock-sources.mjs";
import { confine } from "./workspace.mjs";

const FOLDER = "rebuild/locks";
export const LOCK_FILES = Object.freeze([
  { repo: "rookery", name: "pyproject.toml" },
  { repo: "rookery", name: "uv.lock" },
  { repo: "rookery-ts", name: "package.json" },
  { repo: "rookery-ts", name: "package-lock.json" },
]);

/** Where a lock file sits in this repo. */
export const lockPath = (root, { repo, name }) => join(root, FOLDER, repo, `${name}.txt`);

/**
 * A Python requirement as a name, extras and a version clause. The name is
 * lower case with each run of `-`, `_` and `.` folded to one hyphen.
 *
 * @param {string} spec Such as `anthropic[bedrock]>=2.19,<3`.
 * @returns {{ name: string, extras: string[], specifier: string }}
 */
export function pythonRequirement(spec) {
  const end = spec.search(/[[<>=!~ ]/);
  const name = (end === -1 ? spec : spec.slice(0, end)).toLowerCase().replace(/[-_.]+/g, "-");
  const rest = end === -1 ? "" : spec.slice(end);
  const extras = /^\[([^\]]*)\]/.exec(rest);
  return { name, extras: extras ? (extras[1] ?? "").split(",").map((extra) => extra.trim()).filter(Boolean) : [], specifier: rest.slice(extras ? extras[0].length : 0).replace(/\s+/g, "") };
}

/** An npm spec's package name: the text before its last `@`, unless that `@` opens a scope. */
export function npmName(spec) {
  const at = spec.lastIndexOf("@");
  return at > 0 ? spec.slice(0, at) : spec;
}

/**
 * The strings of one array in a TOML file, such as `dependencies` under `[project]`.
 *
 * @returns {string[] | null} Null when the table or the key isn't there.
 */
export function tomlStrings(text, table, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === `[${table}]`);
  if (start === -1) return null;
  const end = lines.findIndex((line, index) => index > start && /^\[/.test(line.trim()));
  const body = lines.slice(start + 1, end === -1 ? lines.length : end).join("\n");
  const opener = new RegExp(`^${key}\\s*=\\s*\\[`, "m").exec(body);
  if (!opener) return null;
  const found = [];
  let string = null;
  for (const char of body.slice(opener.index + opener[0].length)) {
    if (string !== null) {
      if (char === '"') {
        found.push(string);
        string = null;
      } else string += char;
    } else if (char === '"') string = "";
    else if (char === "]") return found;
  }
  return null;
}

/** Merge requirements by name, in order: extras add up, and the last line's clause stands when it wrote one. */
function mergeRequirements(specs) {
  const merged = new Map();
  for (const { name, extras, specifier } of specs.map(pythonRequirement)) {
    const before = merged.get(name) ?? { extras: [], specifier: "" };
    merged.set(name, { extras: [...new Set([...before.extras, ...extras])].sort(), specifier: specifier === "" ? before.specifier : specifier });
  }
  return merged;
}

/** What the lessons install, read from the plan alone: the first project files, then every install line. */
export function lessonDependencies(plan) {
  const writes = plan.actions.filter((action) => action.type === "write");
  const runs = plan.actions.filter((action) => action.type === "run").map((run) => run.action);
  const pyproject = writes.filter((write) => write.repo === "rookery" && write.path === "pyproject.toml");
  const manifest = writes.findLast((write) => write.repo === "rookery-ts" && write.path === "package.json" && !write.append);
  const base = pyproject.findLast((write) => !write.append);
  if (!base || !manifest) throw new RebuildError("the lessons never write pyproject.toml or package.json");
  const added = (dev) => runs.filter((run) => run.kind === "uv-add" && run.dev === dev).flatMap((run) => run.specs);
  const installed = (dev) => runs.filter((run) => run.kind === "npm-install" && run.dev === dev).flatMap((run) => run.specs.map(npmName));
  return {
    python: {
      main: mergeRequirements([...(tomlStrings(base.code, "project", "dependencies") ?? []), ...added(false)]),
      dev: mergeRequirements([...(tomlStrings(base.code, "dependency-groups", "dev") ?? []), ...added(true)]),
      appended: pyproject.filter((write) => write.append).map((write) => write.code),
    },
    typescript: { manifest: JSON.parse(manifest.code), dependencies: [...new Set(installed(false))].sort(), devDependencies: [...new Set(installed(true))].sort() },
  };
}

/** Faults in one group of the committed pyproject file: names, extras, and the clause a lesson wrote. */
function groupFaults(group, expected, entries) {
  if (entries === null) return [`pyproject.toml: the ${group} list can't be read`];
  const found = mergeRequirements(entries);
  const faults = [];
  for (const name of found.keys()) if (!expected.has(name)) faults.push(`pyproject.toml: ${group} lists ${name}, and no lesson installs it`);
  for (const [name, want] of expected) {
    const have = found.get(name);
    if (!have) faults.push(`pyproject.toml: ${group} lacks ${name}, which a lesson installs`);
    else if (have.extras.join(",") !== want.extras.join(",")) faults.push(`pyproject.toml: ${name} has the extras [${have.extras.join(",")}], and the lessons ask for [${want.extras.join(",")}]`);
    else if (want.specifier !== "" && have.specifier !== want.specifier) faults.push(`pyproject.toml: ${name} is pinned as "${have.specifier}", and the lessons write "${want.specifier}"`);
  }
  return faults;
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Check the committed files against what the lessons install.
 *
 * @param {ReturnType<typeof lessonDependencies>} lessons
 * @param {{ pyproject: string, packageJson: string }} committed The text of the 2 committed manifests.
 * @returns {string[]} One line per fault. Empty when the files are honest.
 */
export function lockFaults(lessons, committed) {
  const faults = [
    ...groupFaults("dependencies", lessons.python.main, tomlStrings(committed.pyproject, "project", "dependencies")),
    ...groupFaults("the dev group", lessons.python.dev, tomlStrings(committed.pyproject, "dependency-groups", "dev")),
    ...lessons.python.appended.filter((text) => !committed.pyproject.includes(text.trimEnd())).map(() => "pyproject.toml: the block a lesson adds at the end isn't there"),
  ];
  let manifest;
  try {
    manifest = JSON.parse(committed.packageJson);
  } catch {
    return [...faults, "package.json: not JSON"];
  }
  for (const key of ["scripts", "engines"]) if (!sameJson(manifest[key], lessons.typescript.manifest[key])) faults.push(`package.json: "${key}" differs from the lesson's file`);
  for (const key of ["dependencies", "devDependencies"]) {
    const have = Object.keys(manifest[key] ?? {}).sort();
    if (!sameJson(have, lessons.typescript[key])) faults.push(`package.json: "${key}" lists [${have.join(", ")}], and the lessons install [${lessons.typescript[key].join(", ")}]`);
  }
  return faults;
}

/**
 * Check the committed lock files, then copy them into the workspace under
 * their real names, over the replayed files.
 *
 * @throws {RebuildError} when a file is missing, the files don't fit the lessons, or a lock fetches from somewhere other than a public registry.
 */
export function applyLocks(root, plan, workspace) {
  const read = (file) => {
    try {
      return readFileSync(lockPath(root, file), "utf8");
    } catch {
      throw new RebuildError(`${FOLDER}/${file.repo}/${file.name}.txt is missing. Make the lock files with "node scripts/rebuild.mjs --mode lessons --repo all --write-locks".`);
    }
  };
  const [pyproject, uvLock, packageJson, packageLock] = LOCK_FILES.map(read);
  const faults = [...lockFaults(lessonDependencies(plan), { pyproject, packageJson }), ...sourceFaults({ uvLock, packageLock })];
  if (faults.length > 0) throw new RebuildError(`the committed lock files can't be used:\n${faults.map((fault) => `  ${fault}`).join("\n")}`);
  for (const file of LOCK_FILES) copyFileSync(lockPath(root, file), confine(workspace.repo(file.repo), file.name));
}

/** Copy the 4 files a lesson-by-lesson run ended with into this repo, under their neutral names. */
export function writeLocks(root, workspace) {
  for (const file of LOCK_FILES) {
    const source = confine(workspace.repo(file.repo), file.name);
    mkdirSync(dirname(lockPath(root, file)), { recursive: true });
    copyFileSync(source, lockPath(root, file));
  }
}
