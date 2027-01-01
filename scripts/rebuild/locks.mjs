// The 4 dependency files of the 2 lesson projects, as this repo commits
// them: under rebuild/locks/ with a .txt suffix, so a code host's dependency
// scanner doesn't read the lesson packages as this site's own. They come
// from a lesson-by-lesson run, and each finished-tree run checks that they
// still list what the lessons install before it uses them.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { RebuildError } from "./errors.mjs";
import { lessonDependencies, lockFaults } from "./lock-faults.mjs";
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
