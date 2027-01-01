import { ContentError } from "./content-errors.ts";
import type { SourceFile } from "./types.ts";

/** A fence opens on 3 or more backticks, a kind and optional attributes. */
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

/** One fence as the scan finds it. A broken fence has a `fault` and runs to the end of the file. */
interface FenceSpan { readonly line: number; readonly end: number; readonly fault: string | null }

/**
 * Find where the fence that opens on line `at` ends. It closes only on a line
 * that is exactly its own backticks. Any other line that holds as many
 * backticks in a row, or more, means the closing line is missing or mistyped:
 * a fence is always longer than the longest run inside it.
 */
function scanFence(lines: readonly string[], at: number, ticks: string): FenceSpan {
  const tooLong = new RegExp(`\`{${ticks.length},}`);
  for (let line = at + 1; line <= lines.length; line += 1) {
    const text = lines[line - 1] as string;
    if (text === ticks) return { line: at, end: line, fault: null };
    const run = tooLong.exec(text)?.[0].length;
    if (run !== undefined) {
      const fault = `this fence holds ${ticks.length} or more backticks in a row on line ${line}: its closing line is missing or mistyped, or it needs at least ${run + 1} backticks`;
      return { line: at, end: lines.length, fault };
    }
  }
  return { line: at, end: lines.length, fault: `this fence is never closed; end it with a line of ${ticks.length} backticks` };
}

/** Every fence of a file, in order. Nothing after a broken fence is read as a fence. */
function fenceSpans(lines: readonly string[]): FenceSpan[] {
  const spans: FenceSpan[] = [];
  let line = 1;
  while (line <= lines.length) {
    const open = matchFenceOpen(lines[line - 1] as string);
    const span = open ? scanFence(lines, line, open.ticks) : null;
    if (span) spans.push(span);
    line = (span?.end ?? line) + 1;
  }
  return spans;
}

/**
 * Read the fence that opens on file line `at`.
 *
 * @throws ContentError at the opening line when `at` opens no fence, when nothing closes it, or when it holds a backtick run as long as its own.
 */
export function readFence(file: string, lines: readonly string[], at: number): RawFence {
  const open = matchFenceOpen(lines[at - 1] ?? "");
  if (!open) throw new ContentError(file, at, "fence", "expected a fence: 3 or more backticks, then a kind");
  const span = scanFence(lines, at, open.ticks);
  if (span.fault !== null) throw new ContentError(file, at, "fence", span.fault);
  return { line: at, end: span.end, info: open.info, code: lines.slice(at, span.end - 1).join("\n") };
}

/**
 * The 1-based numbers of every line inside a fence, open and close lines
 * included. A broken fence runs to the end of the file, so the text checks
 * stay quiet there and the parser reports the fence itself.
 */
export function fenceLineSet(lines: readonly string[]): ReadonlySet<number> {
  const inside = new Set<number>();
  for (const span of fenceSpans(lines)) {
    for (let line = span.line; line <= span.end; line += 1) inside.add(line);
  }
  return inside;
}

/** The 1-based number of every line that opens a fence. Its attribute values are prose, so the text checks read it. */
export function fenceOpenLines(lines: readonly string[]): ReadonlySet<number> {
  return new Set(fenceSpans(lines).map((span) => span.line));
}

/**
 * Check every fence of a file before anything looks for sections in it. A
 * broken fence would hide the `## ` markers after it, and the error would
 * then name a missing section and not the fence.
 *
 * @throws ContentError at the opening line of the first broken fence.
 */
export function expectFences(file: string, lines: readonly string[]): void {
  const broken = fenceSpans(lines).find((span) => span.fault !== null);
  if (broken) throw new ContentError(file, broken.line, "fence", broken.fault as string);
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
