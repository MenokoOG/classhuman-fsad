import { ContentError } from "./content-errors.ts";
import { isFileLang } from "./language-map.ts";
import { expectInfoKeys, parseFence } from "./parse-fence-info.ts";
import { matchFenceOpen } from "./source-file.ts";
import type { ReferenceFile, RepoName } from "./types.ts";

/** The lesson a `## Reference files` section belongs to. File ids are checked against `lessonId` later, by rule V4. */
export interface FilesContext { readonly lessonId: string; readonly stageRepo: RepoName }

const ONLY_FILES = '"## Reference files" holds file fences only';

function isRepoName(value: string): value is RepoName {
  return value === "rookery" || value === "rookery-ts";
}

/**
 * Parse the `file` fences on file lines `from` to `to` (1-based, both
 * included). A fence with no `repo` belongs to the stage's repo.
 *
 * @throws ContentError on anything that isn't a well-formed `file` fence, and on a `repo` that repeats the stage's.
 */
export function parseFiles(file: string, lines: readonly string[], from: number, to: number, context: FilesContext): ReferenceFile[] {
  const files: ReferenceFile[] = [];
  let line = from;
  while (line <= to) {
    const text = lines[line - 1] ?? "";
    if (text === "") {
      line += 1;
      continue;
    }
    if (!matchFenceOpen(text)) throw new ContentError(file, line, "file", ONLY_FILES);
    const fence = parseFence(file, lines, line);
    if (fence.kind !== "file") throw new ContentError(file, line, fence.kind, ONLY_FILES);
    expectInfoKeys(file, line, fence, { required: ["id", "path", "lang"], optional: ["repo", "label"], flags: ["append", "nonascii"] });
    const lang = fence.attrs.get("lang") as string;
    if (!isFileLang(lang)) throw new ContentError(file, line, "file", `unknown lang "${lang}"`);
    const repo = fence.attrs.get("repo") ?? context.stageRepo;
    if (!isRepoName(repo)) throw new ContentError(file, line, "file", `repo must be "rookery" or "rookery-ts", got "${repo}"`);
    if (fence.attrs.has("repo") && repo === context.stageRepo) {
      throw new ContentError(file, line, "file", `repo="${repo}" is this stage's own repo; leave the attribute out`);
    }
    if (fence.end > to) throw new ContentError(file, line, "file", "this fence runs past the end of its section");
    if (fence.end < to && lines[fence.end] !== "") throw new ContentError(file, fence.end + 1, "file", "add a blank line after this file fence");
    files.push({
      id: fence.attrs.get("id") as string,
      path: fence.attrs.get("path") as string,
      label: fence.attrs.get("label") ?? null,
      lang,
      repo,
      append: fence.flags.has("append"),
      code: fence.code,
      line,
    });
    line = fence.end + 1;
  }
  return files;
}
