import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

/** One line of a text file, with its 1-based number. */
export interface TextLine { readonly file: string; readonly line: number; readonly text: string }

/** File name endings that are never text. */
const BINARY = /\.(?:png|ico|woff2?)$/;

let listed: readonly string[] | null = null;

/**
 * Every file git tracks, and every new file it would track: ignored and
 * excluded paths are left out. Paths are from the repo root, sorted.
 *
 * @throws Error when git can't list the files. The scans have nothing to read then, so they must not pass.
 */
export function trackedFiles(): readonly string[] {
  if (listed) return listed;
  let output: string;
  try {
    output = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  } catch (cause) {
    throw new Error(`the text scans need git to list the repo's files (${cause instanceof Error ? cause.message : String(cause)})`, { cause });
  }
  // A file deleted in the working tree is still in git's list until the deletion is staged.
  listed = output.split("\0").filter((path) => path !== "" && existsSync(path)).sort();
  return listed;
}

/** True when a path is `part` itself or sits under the folder `part/`. */
const isUnder = (path: string, part: string): boolean => (part.endsWith("/") ? path.startsWith(part) : path === part);

/**
 * The text lines of the tracked files under any of `parts`. A part is a
 * folder ending in `/` or 1 file path. With no part, every tracked file is read.
 */
export function textLines(...parts: string[]): TextLine[] {
  const files = trackedFiles().filter((path) => !BINARY.test(path) && (parts.length === 0 || parts.some((part) => isUnder(path, part))));
  return files.flatMap((file) => readFileSync(file, "utf8").split("\n").map((text, index) => ({ file, line: index + 1, text })));
}

/** `file:line: text`, cut to a length a person can read in a failure message. */
export function showLine(hit: TextLine): string {
  return `${hit.file}:${hit.line}: ${hit.text.trim().slice(0, 160)}`;
}
