import { ContentError } from "./content-errors.ts";
import { expectInfoKeys, parseFenceInfo } from "./parse-fence-info.ts";
import { parseInline } from "./parse-inline.ts";
import { matchFenceOpen, readFence } from "./source-file.ts";
import type { StepLine } from "./parse-steps.ts";
import type { Block, CriteriaBlock, DocsBlock, FactKind, FactsBlock, NoteBlock, WeightsBlock } from "./types.ts";

export interface ContainerRow { readonly line: number; readonly text: string }

/** One `:::` container as it sits in the file. Lines are 1-based file lines. */
export interface Container {
  /** The opening line. */
  readonly line: number;
  readonly name: string;
  readonly attrs: ReadonlyMap<string, string>;
  readonly flags: ReadonlySet<string>;
  /** Every non-blank line between open and close. */
  readonly rows: readonly ContainerRow[];
  /** The blank lines between open and close. Row containers allow none. */
  readonly blankLines: readonly number[];
  /** The closing `:::` line. */
  readonly end: number;
}

const OPEN = /^:::([a-z]+(?: .*)?)$/;
const FACT_KINDS: ReadonlyMap<string, FactKind> = new Map<string, FactKind>([["Build", "build"], ["Test", "test"], ["Not tested", "not-tested"]]);

/** True when `text` opens a container. */
export function isContainerOpen(text: string): boolean {
  return OPEN.test(text);
}

/**
 * Read the container that opens on file line `at`. A `:::` line closes the
 * innermost open container, and nothing inside a fence counts.
 *
 * @throws ContentError at the opening line when `at` opens no container or nothing closes it.
 */
export function parseContainer(file: string, lines: readonly string[], at: number): Container {
  const open = OPEN.exec(lines[at - 1] ?? "");
  if (!open) throw new ContentError(file, at, "container", "expected a container: ::: then a name");
  const info = parseFenceInfo(file, at, open[1] as string);
  const rows: ContainerRow[] = [];
  const blankLines: number[] = [];
  let depth = 1;
  for (let line = at + 1; line <= lines.length; line += 1) {
    const text = lines[line - 1] as string;
    if (text === ":::") depth -= 1;
    if (depth === 0) return { line: at, name: info.kind, attrs: info.attrs, flags: info.flags, rows, blankLines, end: line };
    if (OPEN.test(text)) depth += 1;
    if (text === "") blankLines.push(line);
    else rows.push({ line, text });
    if (matchFenceOpen(text)) {
      const end = readFence(file, lines, line).end;
      for (let inner = line + 1; inner <= end; inner += 1) rows.push({ line: inner, text: lines[inner - 1] as string });
      line = end;
    }
  }
  throw new ContentError(file, at, info.kind, "this container is never closed; end it with a ::: line");
}

/** The rows of a container that holds 1 row per line: no attributes, no blank lines. */
function plainRows(file: string, container: Container): readonly ContainerRow[] {
  expectInfoKeys(file, container.line, { kind: container.name, attrs: container.attrs, flags: container.flags }, {});
  const blank = container.blankLines[0];
  if (blank !== undefined) throw new ContentError(file, blank, container.name, "rows sit on consecutive lines; remove the blank line");
  return container.rows;
}

/** The text of a `- ` row. */
function dashRow(file: string, name: string, row: ContainerRow): string {
  if (!row.text.startsWith("- ")) throw new ContentError(file, row.line, name, 'each row starts with "- "');
  return row.text.slice(2);
}

/** `:::facts`: 1 row per line, `Term :: inline`. */
export function factsBlock(file: string, container: Container): FactsBlock {
  const rows = plainRows(file, container).map((row) => {
    const split = row.text.indexOf(" :: ");
    if (split <= 0) throw new ContentError(file, row.line, "facts", 'each row is "Term :: text"');
    const term = row.text.slice(0, split);
    return { term, kind: FACT_KINDS.get(term) ?? "other", text: parseInline(file, row.line, "facts", row.text.slice(split + 4)) };
  });
  return { kind: "facts", rows, line: container.line };
}

/** `:::criteria`: 1 box per line. Ids are `K-cN`, by position. */
export function criteriaBlock(file: string, container: Container, lessonId: string | null): CriteriaBlock {
  if (lessonId === null) throw new ContentError(file, container.line, "criteria", "criteria belong to a lesson");
  const items = plainRows(file, container).map((row, index) => ({
    id: `${lessonId}-c${index + 1}`,
    text: parseInline(file, row.line, "criteria", dashRow(file, "criteria", row)),
  }));
  return { kind: "criteria", items, line: container.line };
}

/** `:::docs`: 1 `https` link per line, with optional plain text after it. */
export function docsBlock(file: string, container: Container): DocsBlock {
  const items = plainRows(file, container).map((row) => {
    const [link, after, ...rest] = parseInline(file, row.line, "docs", dashRow(file, "docs", row));
    const afterText = after === undefined ? "" : after.kind === "text" ? after.text : null;
    if (link?.kind !== "link" || link.target.kind !== "https" || afterText === null || rest.length > 0) {
      throw new ContentError(file, row.line, "docs", "each row is 1 https link, then optional plain text");
    }
    return { link, after: afterText };
  });
  return { kind: "docs", items, line: container.line };
}

/** `:::weights`: 1 bar per line, `label | bar | value`. */
export function weightsBlock(file: string, container: Container): WeightsBlock {
  const rows = plainRows(file, container).map((row) => {
    const [label, bar, value, ...rest] = row.text.split(" | ");
    if (!label || bar === undefined || !value || rest.length > 0 || !/^\d+$/.test(bar)) {
      throw new ContentError(file, row.line, "weights", 'each row is "label | bar | value", and bar is a whole number');
    }
    return { label, bar: Number(bar), value };
  });
  return { kind: "weights", rows, line: container.line };
}

/** `:::note`: a title, an optional `warn` or `pause` flag, 1 paragraph, then at most 1 `cmd` fence. */
export function noteBlock(file: string, container: Container, body: readonly (Block | StepLine)[]): NoteBlock {
  expectInfoKeys(file, container.line, { kind: "note", attrs: container.attrs, flags: container.flags }, { required: ["title"], flags: ["warn", "pause"] });
  if (container.flags.size > 1) throw new ContentError(file, container.line, "note", "a note is warn or pause, not both");
  const [text, command, ...rest] = body;
  if (text?.kind !== "paragraph" || (command !== undefined && command.kind !== "command") || rest.length > 0) {
    throw new ContentError(file, container.line, "note", "a note holds 1 paragraph, then at most 1 cmd fence");
  }
  const variant = container.flags.has("warn") ? "warn" : container.flags.has("pause") ? "pause" : "plain";
  return { kind: "note", variant, title: container.attrs.get("title") as string, text: text.text, command: command ?? null, line: container.line };
}
