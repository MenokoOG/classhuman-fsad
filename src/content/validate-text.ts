import { ContentError } from "./content-errors.ts";
import { fenceOpenLines } from "./source-file.ts";
import type { SourceFile } from "./types.ts";

/**
 * The "hidden" set: Unicode categories Cc, Cf, Zl, Zp, Co, Cs and Cn, and
 * every space separator other than the plain space.
 */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}\p{Cn}]|[^\P{Zs} ]/gu;
const BOM = "\uFEFF";

const codePoint = (char: string): string => `U+${(char.codePointAt(0) as number).toString(16).toUpperCase().padStart(4, "0")}`;

/** The faults of one line of prose. A tab and a CR are rule V27's, so rule V26 skips them. */
function lineFaults(file: string, line: number, text: string, startsWithBom: boolean): ContentError[] {
  const errors: ContentError[] = [];
  for (const match of text.matchAll(HIDDEN)) {
    const char = match[0];
    if (char === "\t" || char === "\r" || (startsWithBom && match.index === 0)) continue;
    errors.push(new ContentError(file, line, "V26", `hidden character ${codePoint(char)} at column ${match.index + 1}; remove it or write it in a fence with the nonascii flag`));
    break;
  }
  const tab = text.indexOf("\t");
  if (tab !== -1) errors.push(new ContentError(file, line, "V27", `a tab at column ${tab + 1}; use spaces`));
  if (text.endsWith(" ")) errors.push(new ContentError(file, line, "V27", "trailing space; remove it"));
  if (text.includes("\r")) errors.push(new ContentError(file, line, "V27", "a CR line end; save the file with LF line ends"));
  return errors;
}

/** The faults of one file, in line order. */
function fileFaults(source: SourceFile): ContentError[] {
  const { file, text, lines, fenceLines } = source;
  if (text === "") return [new ContentError(file, 0, "V27", "the file is empty")];
  const errors: ContentError[] = [];
  const startsWithBom = text.startsWith(BOM);
  if (startsWithBom) errors.push(new ContentError(file, 1, "V27", "the file starts with a byte order mark; remove it"));
  // A fence's opening line is checked too: its title, path and label are prose, and only its content is kept as bytes.
  const opens = fenceOpenLines(lines);
  lines.forEach((line, index) => {
    if (!fenceLines.has(index + 1) || opens.has(index + 1)) errors.push(...lineFaults(file, index + 1, line, startsWithBom && index === 0));
  });
  const ending = !text.endsWith("\n") ? "none" : text.endsWith("\n\n") ? "more" : null;
  if (ending) errors.push(new ContentError(file, lines.length, "V27", `the file must end with exactly 1 newline; it has ${ending}`));
  return errors;
}

/**
 * Check the raw lines of every file (validator rules V26 and V27): no hidden
 * character, tab, trailing space or CR outside a fence's content, no byte
 * order mark, and exactly 1 final newline. A fence's opening line is checked.
 * The lines between it and its closing line aren't.
 *
 * @returns every fault, in file then line order. Never throws.
 */
export function validateText(sources: readonly SourceFile[]): ContentError[] {
  return [...sources].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)).flatMap(fileFaults);
}
