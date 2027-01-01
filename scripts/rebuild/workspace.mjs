// The temp tree the lessons are replayed into, and the only code that
// writes into it. Every path is checked twice: by its text, and by where it
// really lands on disk.
import { appendFileSync, chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { RebuildError } from "./errors.mjs";

export const REPOS = Object.freeze(["rookery", "rookery-ts"]);

const isInside = (root, path) => path === root || path.startsWith(root + sep);

function linkStat(path) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

/**
 * The absolute path of `relative` under `root`, or an error. Refused: an
 * absolute path, a home path, a backslash, a `..` part, a path that lands
 * outside `root`, and a path that reaches outside through a link.
 *
 * @param {string} root A real path: no link on the way to it.
 * @param {string} relative A path inside `root`. The empty text is `root` itself.
 * @returns {string}
 * @throws {RebuildError} with exit code 2.
 */
export function confine(root, relative) {
  const refuse = (why) => new RebuildError(`a path that ${why}: ${JSON.stringify(relative)}`);
  if (typeof relative !== "string" || /^[/~]/.test(relative) || /[\\\0]/.test(relative) || relative.split("/").includes("..")) throw refuse("could leave the workspace");
  const target = resolve(root, relative);
  if (!isInside(root, target)) throw refuse("leaves the workspace");
  if (linkStat(target)?.isSymbolicLink()) throw refuse("is a link");
  let existing = target;
  while (linkStat(existing) === null) existing = dirname(existing);
  let real;
  try {
    real = realpathSync(existing);
  } catch {
    throw refuse("runs through a broken link");
  }
  if (!isInside(root, real)) throw refuse("leaves the workspace through a link");
  return target;
}

/** Stop when `folder` sits inside a git repo: the lessons write agent settings and hooks, and those must never land in one. */
function assertOutsideRepos(folder) {
  for (let at = folder; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) throw new RebuildError(`the temp folder ${folder} is inside the repo at ${at}. The rebuild only runs outside every repo.`);
    if (dirname(at) === at) return;
  }
}

/** Remove a folder. Some tools leave folders that can't be written to, so those get their write bit back first. */
function removeTree(folder) {
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    const open = (at) => {
      chmodSync(at, 0o700);
      for (const entry of readdirSync(at, { withFileTypes: true })) if (entry.isDirectory()) open(join(at, entry.name));
    };
    open(folder);
    rmSync(folder, { recursive: true, force: true });
  }
}

/**
 * Make a fresh workspace: a folder that holds `rookery/` and `rookery-ts/`,
 * and a second folder that is `HOME` for every child process.
 *
 * @param {string} [base] Where temp folders go. The system temp folder by default.
 * @returns {{ root: string, home: string, repo(name: string): string, remove(): void }}
 * @throws {RebuildError} when `base` is inside a git repo.
 */
export function createWorkspace(base = tmpdir()) {
  const real = realpathSync(base);
  assertOutsideRepos(real);
  const root = mkdtempSync(join(real, "fsad-rebuild-"));
  const home = mkdtempSync(join(real, "fsad-rebuild-home-"));
  for (const name of REPOS) mkdirSync(join(root, name));
  return {
    root,
    home,
    repo(name) {
      if (!REPOS.includes(name)) throw new RebuildError(`no such repo in the workspace: ${name}`);
      return join(root, name);
    },
    remove() {
      removeTree(root);
      removeTree(home);
    },
  };
}

/**
 * Write a reference file. The bytes are the code plus a final newline when
 * the code has none. An append goes on the end of a file an earlier lesson
 * wrote, after making sure that file ends with a newline.
 */
export function writeFile(workspace, repo, path, code, append) {
  const target = confine(workspace.repo(repo), path);
  if (path === "") throw new RebuildError(`a reference file with no path in ${repo}`);
  const text = code.endsWith("\n") ? code : `${code}\n`;
  if (!append) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
    return;
  }
  if (!existsSync(target)) throw new RebuildError(`an append to a file no lesson wrote yet: ${repo}/${path}`);
  const before = readFileSync(target, "utf8");
  writeFileSync(target, `${before}${before === "" || before.endsWith("\n") ? "" : "\n"}${text}`);
}

/** `mkdir -p`: make a folder and its parents. */
export function makeFolder(workspace, repo, path) {
  mkdirSync(confine(workspace.repo(repo), path), { recursive: true });
}

/** `touch`: create an empty file when it is absent. A file that exists is never changed. */
export function touchFile(workspace, repo, path) {
  const target = confine(workspace.repo(repo), path);
  if (existsSync(target)) return;
  if (!existsSync(dirname(target))) throw new RebuildError(`touch on a file whose folder no lesson made: ${repo}/${path}`);
  writeFileSync(target, "", { flag: "wx" });
}

/** Every folder and file under `folder`, as paths from it, parents first. Links are left out. */
function treeOf(folder, at = "") {
  return readdirSync(join(folder, at), { withFileTypes: true }).flatMap((entry) => {
    const path = join(at, entry.name);
    if (entry.isSymbolicLink()) return [];
    return entry.isDirectory() ? [{ path, isFolder: true }, ...treeOf(folder, path)] : [{ path, isFolder: false }];
  });
}

/**
 * `cp -r ../<from>/<path> .`: copy a folder of one repo into the root of the
 * other. Links are never copied. Every destination path is checked before the
 * first byte is written, since a link may already sit inside the destination.
 */
export function copyFolder(workspace, fromRepo, path, toRepo) {
  const source = confine(workspace.repo(fromRepo), path);
  if (path === "" || !linkStat(source)?.isDirectory()) throw new RebuildError(`cp -r of something that isn't a folder the lessons made: ${fromRepo}/${path}`);
  const name = basename(path);
  const target = confine(workspace.repo(toRepo), name);
  const copies = treeOf(source).map((entry) => ({ ...entry, to: confine(workspace.repo(toRepo), join(name, entry.path)) }));
  mkdirSync(target, { recursive: true });
  for (const { path: inside, isFolder, to } of copies) {
    if (isFolder) mkdirSync(to, { recursive: true });
    else copyFileSync(join(source, inside), to);
  }
}

/** `echo "<text>" >> <file>`: add the text and a newline to the end of a file. */
export function appendLine(workspace, repo, file, text) {
  const target = confine(workspace.repo(repo), file);
  if (file === "") throw new RebuildError(`an append with no file name in ${repo}`);
  appendFileSync(target, `${text}\n`);
}
