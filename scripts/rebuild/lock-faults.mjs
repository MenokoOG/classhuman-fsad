// Do the committed manifests of the 2 lesson projects still say what the
// lessons say? Everything in them must come from a lesson: the packages, the
// ranges a lesson wrote, and every other line.
import { RebuildError } from "./errors.mjs";
import { npmName, pythonRequirement, tomlStrings, withoutList } from "./requirements.mjs";

/** Merge requirements by name, in order: extras add up, and the last line's clause stands when it wrote one. */
function mergeRequirements(specs) {
  const merged = new Map();
  for (const { name, extras, specifier } of specs.map(pythonRequirement)) {
    const before = merged.get(name) ?? { extras: [], specifier: "" };
    merged.set(name, { extras: [...new Set([...before.extras, ...extras])].sort(), specifier: specifier === "" ? before.specifier : specifier });
  }
  return merged;
}

/** What a pyproject file says besides its 2 dependency lists. */
const restOf = (text) => withoutList(withoutList(text, "project", "dependencies"), "dependency-groups", "dev");

/** A lesson's package.json as data. */
function readManifest(write) {
  try {
    return JSON.parse(write.code);
  } catch {
    throw new RebuildError(`${write.lessonId}, step ${write.stepId}: file ${write.fileId}: package.json isn't JSON`);
  }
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
      rest: restOf([base, ...pyproject.filter((write) => write.append)].map((write) => write.code.replace(/\n?$/, "\n")).join("")),
      appended: pyproject.filter((write) => write.append).map((write) => write.code),
    },
    typescript: { manifest: readManifest(manifest), specs: runs.filter((run) => run.kind === "npm-install").flatMap((run) => run.specs), dependencies: [...new Set(installed(false))].sort(), devDependencies: [...new Set(installed(true))].sort() },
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
const NPM_LISTS = ["dependencies", "devDependencies"];

/**
 * True when a version npm chose fits the range a lesson wrote. `^1.19` allows
 * 1.25.0 and refuses 1.18.0 and 2.0.0. `24` allows any 24. An empty range allows any version.
 */
function fitsRange(version, asked) {
  const have = version.split(".").map(Number);
  const want = asked.replace(/^[~^]/, "").split(".").filter(Boolean).map(Number);
  const firstSet = want.findIndex((part) => part > 0);
  const fixed = asked.startsWith("^") && firstSet !== -1 ? firstSet + 1 : want.length;
  if (!want.slice(0, fixed).every((part, at) => have[at] === part)) return false;
  const differs = want.findIndex((part, at) => have[at] !== part);
  return differs === -1 || have[differs] > want[differs];
}

/** Faults in the version ranges of the committed package.json. npm writes the version it chose as `^x.y.z`. */
function rangeFaults(specs, manifest) {
  const asked = new Map(specs.map((spec) => [npmName(spec), spec.slice(npmName(spec).length + 1)]));
  return NPM_LISTS.flatMap((key) => Object.entries(manifest[key] ?? {})).flatMap(([name, range]) => {
    const want = asked.get(name);
    if (want === undefined || (/^\^\d+\.\d+\.\d+$/.test(range) && fitsRange(range.slice(1), want))) return [];
    return [`package.json: ${name} has the range "${range}", and the lessons ask for "${want === "" ? "any version" : want}"`];
  });
}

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
    ...(restOf(committed.pyproject) === lessons.python.rest ? [] : ["pyproject.toml: something besides the 2 dependency lists differs from the lessons' file"]),
  ];
  let manifest;
  try {
    manifest = JSON.parse(committed.packageJson);
  } catch {
    return [...faults, "package.json: not JSON"];
  }
  const others = new Set([...Object.keys(manifest), ...Object.keys(lessons.typescript.manifest)].filter((key) => !NPM_LISTS.includes(key)));
  for (const key of others) if (!sameJson(manifest[key], lessons.typescript.manifest[key])) faults.push(`package.json: "${key}" differs from the lesson's file`);
  faults.push(...rangeFaults(lessons.typescript.specs, manifest));
  for (const key of NPM_LISTS) {
    const have = Object.keys(manifest[key] ?? {}).sort();
    if (!sameJson(have, lessons.typescript[key])) faults.push(`package.json: "${key}" lists [${have.join(", ")}], and the lessons install [${lessons.typescript[key].join(", ")}]`);
  }
  return faults;
}
