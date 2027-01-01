import { ContentError } from "./content-errors.ts";
import { isFileLang, languageForPath } from "./language-map.ts";
import type { Course, ReferenceFile, RepoName } from "./types.ts";

const REPOS: readonly string[] = ["rookery", "rookery-ts"];

/** Rule V16: a plain relative path. */
function isPlainPath(path: string): boolean {
  const parts = path.split("/");
  return !path.startsWith("~") && !path.includes("\\") && !parts.includes("..") && !parts.includes("");
}

/** The path inside the file's own repo: a file in the other repo is written with that repo's name in front (spec 2.6). */
function pathInRepo(file: ReferenceFile, stageRepo: RepoName): string {
  const prefix = `${file.repo}/`;
  return file.repo !== stageRepo && file.path.startsWith(prefix) ? file.path.slice(prefix.length) : file.path;
}

/**
 * The rules about reference files: V4 and V15 to V18. Files are read in
 * course order, so an `append` file can be checked against what came before.
 */
export function validateFiles(course: Course): ContentError[] {
  const errors: ContentError[] = [];
  const written = new Set<string>();
  for (const stage of course.stages) {
    for (const lesson of stage.lessons) {
      lesson.files.forEach((file, index) => {
        const fault = (rule: string, detail: string): number => errors.push(new ContentError(lesson.file, file.line, rule, detail));
        const id = `f-${lesson.id}-${index + 1}`;
        if (file.id !== id) fault("V4", `file ${index + 1} of lesson "${lesson.id}" has the id "${id}", not "${file.id}"`);
        const lang = languageForPath(file.path);
        if (!isFileLang(file.lang) || file.lang !== lang) fault("V15", `the path "${file.path}" takes lang="${lang}", not "${file.lang}"`);
        if (!isPlainPath(file.path)) fault("V16", `the path "${file.path}" isn't a plain relative path: no leading / or ~, no .. part, no backslash, no empty part`);
        if (!REPOS.includes(file.repo)) fault("V17", `repo is "rookery" or "rookery-ts", not "${file.repo}"`);
        else if (file.repo !== stage.repo && !file.path.startsWith(`${file.repo}/`)) fault("V17", `this file is in the other repo, so its path starts with "${file.repo}/"`);
        const key = `${file.repo}:${pathInRepo(file, stage.repo)}`;
        if (file.append && !written.has(key)) {
          fault("V18", `an append file adds to a file an earlier lesson wrote, and nothing wrote "${pathInRepo(file, stage.repo)}" in ${file.repo}`);
        }
        written.add(key);
      });
    }
  }
  return errors;
}
