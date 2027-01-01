import { ContentError } from "./content-errors.ts";
import type { SourceFile } from "./types.ts";

/** A fence opens on 3 or more backticks, a kind and optional attributes (spec 2.6). */
const FENCE_OPEN = /^(`{3,})([a-z]+(?: .*)?)$/;

/** One fence as it sits in the file. Lines are 1-based file lines. */
export interface RawFence {
  /** The opening line. */
  readonly line: number;
  /** The closing line. */
  readonly end: number;
  /** The text after the backticks on the opening line. */
  readonly info: string;
  /** Every line between open and close, joined with `\n`. Nothing is trimmed. */
  readonly code: string;
}

/** The backticks and info text when `text` opens a fence, else `null`. */
export function matchFenceOpen(text: string): { readonly ticks: string; readonly info: string } | null {
  const match = FENCE_OPEN.exec(text);
  return match ? { ticks: match[1] as string, info: match[2] as string } : null;
}

/** The line that closes the fence opened on line `at`, or 0 when nothing closes it. */
function closingLine(lines: readonly string[], at: number, ticks: string): number {
  for (let line = at + 1; line <= lines.length; line += 1) {
    if (lines[line - 1] === ticks) return line;
  }
  return 0;
}

/**
 * Read the fence that opens on file line `at`. It closes only on a line that is
 * exactly the opening backticks.
 *
 * @throws ContentError at the opening line when `at` opens no fence or nothing closes it.
 */
export function readFence(file: string, lines: readonly string[], at: number): RawFence {
  const open = matchFenceOpen(lines[at - 1] ?? "");
  if (!open) throw new ContentError(file, at, "fence", "expected a fence: 3 or more backticks, then a kind");
  const end = closingLine(lines, at, open.ticks);
  if (end === 0) throw new ContentError(file, at, "fence", `this fence is never closed; end it with a line of ${open.ticks.length} backticks`);
  return { line: at, end, info: open.info, code: lines.slice(at, end - 1).join("\n") };
}

/**
 * The 1-based numbers of every line inside a fence, open and close lines
 * included. An unclosed fence runs to the end of the file, so the text checks
 * stay quiet there and the parser reports the fence itself.
 */
export function fenceLineSet(lines: readonly string[]): ReadonlySet<number> {
  const inside = new Set<number>();
  let line = 1;
  while (line <= lines.length) {
    const open = matchFenceOpen(lines[line - 1] as string);
    if (!open) {
      line += 1;
      continue;
    }
    const close = closingLine(lines, line, open.ticks);
    const end = close === 0 ? lines.length : close;
    for (let inner = line; inner <= end; inner += 1) inside.add(inner);
    line = end + 1;
  }
  return inside;
}

/**
 * Split a content file into lines and find its fences. Nothing is normalized:
 * a CR, a tab or a missing final newline stays for the text checks to report.
 * The file's one final newline ends the last line and adds no empty line.
 */
export function readSourceFile(file: string, text: string): SourceFile {
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return { file, text, lines, fenceLines: fenceLineSet(lines) };
}
