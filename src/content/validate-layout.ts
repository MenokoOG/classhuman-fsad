import { ContentError } from "./content-errors.ts";

const PAGE_IDS = ["home", "laws", "setup", "exam-maps", "finder", "tested", "about"] as const;
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const STAGES = "content/stages/";
const STAGE_FOLDER = new RegExp(`^${STAGES}[0-9]{2}-${SLUG}/`);
/** What a stage folder may hold, as the path after the folder's own. */
const IN_STAGE = new RegExp(`^(?:stage\\.md|lessons/|lessons/${SLUG}\\.md)?$`);
const TOP: readonly string[] = ["content/course.md", "content/pages/", STAGES, ...PAGE_IDS.map((id) => `content/pages/${id}.md`)];

/** The stage folder a path sits in, with its trailing slash, or `null`. */
function stageFolderOf(path: string): string | null {
  return STAGE_FOLDER.exec(path)?.[0] ?? null;
}

function isAllowed(path: string): boolean {
  if (TOP.includes(path)) return true;
  const folder = stageFolderOf(path);
  return folder !== null && IN_STAGE.test(path.slice(folder.length));
}

/** Rule V1: a path that 2.1 doesn't allow. A folder is reported once, and what's inside it isn't. */
function extras(paths: readonly string[]): ContentError[] {
  const errors: ContentError[] = [];
  const reported: string[] = [];
  for (const path of paths) {
    if (isAllowed(path) || reported.some((folder) => path.startsWith(folder))) continue;
    // A folder that doesn't belong is the fault, not each file under it.
    const folder = `${path.split("/").slice(0, 3).join("/")}/`;
    const at = path.startsWith(folder) && stageFolderOf(path) === null ? folder : path;
    const isFolder = at.endsWith("/");
    if (isFolder) reported.push(at);
    errors.push(new ContentError(at, 0, "V1", `this ${isFolder ? "folder" : "file"} isn't part of the content layout; remove it`));
  }
  return errors;
}

/** Rule V29: a file the layout needs that isn't there. */
function missing(paths: readonly string[]): ContentError[] {
  const has = new Set(paths);
  const errors = TOP.filter((path) => !path.endsWith("/") && !has.has(path)).map((path) => new ContentError(path, 0, "V29", "this file is missing"));
  const stages = [...new Set(paths.map(stageFolderOf).filter((folder) => folder !== null))];
  if (stages.length === 0) errors.push(new ContentError(STAGES, 0, "V29", "the course has no stage folder"));
  for (const stage of stages) {
    if (!has.has(`${stage}stage.md`)) errors.push(new ContentError(`${stage}stage.md`, 0, "V29", "this file is missing"));
    const lessons = `${stage}lessons/`;
    if (!paths.some((path) => path.startsWith(lessons) && path.endsWith(".md") && isAllowed(path))) {
      errors.push(new ContentError(lessons, 0, "V29", "this stage has no lesson file"));
    }
  }
  return errors;
}

/**
 * Check the folder listing alone (validator rules V1 and V29, spec 3.3).
 *
 * @param paths every path under `content/`, from the repo root, with `/`
 * between parts: `content/course.md`. A folder ends with a slash:
 * `content/pages/`.
 * @returns every fault, in path order. Never throws.
 */
export function validateLayout(paths: readonly string[]): ContentError[] {
  const sorted = [...paths].sort();
  return [...extras(sorted), ...missing(sorted)].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}
