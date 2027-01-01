import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { assembleCourse } from "./assemble-course.ts";
import { ContentError, ContentErrors } from "./content-errors.ts";
import { readSourceFile } from "./source-file.ts";
import { validateCourse } from "./validate-course.ts";
import { validateLayout } from "./validate-layout.ts";
import { validateText } from "./validate-text.ts";
import type { Course, SourceFile } from "./types.ts";

const CONTENT = "content";
const PACKAGE = "package.json";
const cache = new Map<string, Course>();

const reason = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

/** Every path under `folder`, from the repo root, in the form `validateLayout` takes: a folder ends with a slash. */
function listPaths(root: string, folder: string): string[] {
  const paths: string[] = [];
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) paths.push(`${path}/`, ...listPaths(root, path));
    else paths.push(path);
  }
  return paths;
}

/** The listing of `content/`. A root with no such folder has an empty listing, and rule V29 reports what's missing. */
function listContent(root: string): string[] {
  try {
    return listPaths(root, CONTENT);
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw cause;
  }
}

/** Read 1 content file as strict UTF-8. A byte order mark is kept, for rule V27 to report. */
function readSource(root: string, file: string): SourceFile | ContentError {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(join(root, file));
  } catch (cause) {
    return new ContentError(file, 0, "file", `this file can't be read (${reason(cause)})`);
  }
  try {
    return readSourceFile(file, new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    return new ContentError(file, 0, "file", "this file isn't valid UTF-8");
  }
}

/** The `version` in the root's package.json, read the same way by plain Node, Vitest and the Next build. */
function readAppVersion(root: string): string {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(root, PACKAGE), "utf8"));
  } catch (cause) {
    throw new ContentErrors([new ContentError(PACKAGE, 0, "version", `this file can't be read (${reason(cause)})`)]);
  }
  const version = typeof parsed === "object" && parsed !== null && "version" in parsed ? parsed.version : undefined;
  if (typeof version !== "string") throw new ContentErrors([new ContentError(PACKAGE, 0, "version", 'this file has no "version" text')]);
  return version;
}

/** End the load when a pass found a fault. */
function stopOn(errors: readonly ContentError[]): void {
  if (errors.length > 0) throw new ContentErrors(errors);
}

/**
 * Build time only. List and read `content/`, run the 4 passes of spec 3.3 and
 * return the course: the layout, the raw text, the parsers, then the rules
 * that need the whole course. The load stops after the first pass that finds
 * a fault. A good course is kept, so each root is read once per process.
 *
 * @param root the repo root: the folder that holds `content/` and package.json.
 * @throws ContentErrors with every fault of the pass that failed. A thrown error fails the build.
 */
export function loadCourse(root: string = process.cwd()): Course {
  const key = resolve(root);
  const cached = cache.get(key);
  if (cached) return cached;

  const appVersion = readAppVersion(key);
  const paths = listContent(key);
  stopOn(validateLayout(paths));

  const read = paths.filter((path) => !path.endsWith("/")).sort().map((file) => readSource(key, file));
  const sources = read.filter((each): each is SourceFile => !(each instanceof ContentError));
  const unread = read.filter((each): each is ContentError => each instanceof ContentError);
  stopOn([...unread, ...validateText(sources)]);

  const { course, errors } = assembleCourse(sources);
  if (!course) throw new ContentErrors(errors);
  stopOn(validateCourse(course, { appVersion }));

  cache.set(key, course);
  return course;
}
