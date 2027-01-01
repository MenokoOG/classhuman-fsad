import { isAllowedIn } from "./block-sections.ts";
import type { PlacedKind } from "./block-sections.ts";
import { ContentError } from "./content-errors.ts";
import { criteriaBlock, docsBlock, factsBlock, isContainerOpen, noteBlock, parseContainer, weightsBlock } from "./parse-container.ts";
import { commandBlock, diagramBlock, expectInfoKeys, parseFence } from "./parse-fence-info.ts";
import { parseInline } from "./parse-inline.ts";
import { buildSteps, matchStepLine } from "./parse-steps.ts";
import type { StepLine } from "./parse-steps.ts";
import { parseTable } from "./parse-table.ts";
import { matchFenceOpen } from "./source-file.ts";
import type { Block, BlockContext, HeadingBlock, ListBlock, RevealBlock } from "./types.ts";

type Item = Block | StepLine;
interface Parsed { readonly item: Item; readonly end: number }

const REVEAL = /^(Self-check|Try first): (.*)$/;
const ANCHOR = / \{#([^{}]*)\}$/;

function heading(file: string, line: number, text: string, context: BlockContext): HeadingBlock {
  const anchor = ANCHOR.exec(text);
  if (anchor && context.section !== "page") throw new ContentError(file, line, "heading", "only a page file's heading takes a {#anchor}");
  const title = anchor ? text.slice(0, anchor.index) : text;
  if (title === "") throw new ContentError(file, line, "heading", "the heading has no text");
  return { kind: "heading", text: title, anchor: anchor?.[1] ?? null, line };
}

function list(file: string, lines: readonly string[], at: number, to: number, ordered: boolean): Parsed {
  const items: ListBlock["items"][number][] = [];
  let line = at;
  for (; line <= to && lines[line - 1] !== ""; line += 1) {
    const prefix = ordered ? `${items.length + 1}. ` : "- ";
    const text = lines[line - 1] as string;
    if (!text.startsWith(prefix)) throw new ContentError(file, line, "list", `expected a list item that starts with "${prefix}"; add a blank line to end the list`);
    items.push(parseInline(file, line, "list", text.slice(prefix.length)));
  }
  return { item: { kind: "list", ordered, items, line: at }, end: line - 1 };
}

function reveal(file: string, lines: readonly string[], at: number, to: number, match: RegExpExecArray): Parsed {
  const answer = at < to ? (lines[at] as string) : "";
  if (!answer.startsWith("Answer: ")) throw new ContentError(file, at + 1, "reveal", 'the line after the question starts with "Answer: "');
  const block: RevealBlock = {
    kind: "reveal",
    variant: match[1] === "Self-check" ? "self-check" : "try-first",
    question: parseInline(file, at, "reveal", match[2] as string),
    answer: parseInline(file, at + 1, "reveal", answer.slice(8)),
    line: at,
  };
  return { item: block, end: at + 1 };
}

function fence(file: string, lines: readonly string[], at: number): Parsed {
  const read = parseFence(file, lines, at);
  if (read.kind === "cmd") return { item: commandBlock(file, read), end: read.end };
  if (read.kind === "layout" || read.kind === "flow") return { item: diagramBlock(file, read, read.kind), end: read.end };
  const detail = read.kind === "file" ? 'a file fence goes under "## Reference files"' : "unknown fence kind; use cmd, layout or flow here";
  throw new ContentError(file, at, read.kind, detail);
}

function container(file: string, lines: readonly string[], at: number, context: BlockContext): Parsed {
  const read = parseContainer(file, lines, at);
  const body = (section: "note" | "step"): Item[] => parseItems(file, lines, at + 1, read.end - 1, { section, lessonId: context.lessonId });
  let item: Block;
  if (read.name === "note") item = noteBlock(file, read, body("note"));
  else if (read.name === "facts") item = factsBlock(file, read);
  else if (read.name === "criteria") item = criteriaBlock(file, read, context.lessonId);
  else if (read.name === "docs") item = docsBlock(file, read);
  else if (read.name === "weights") item = weightsBlock(file, read);
  else if (read.name === "steps") {
    expectInfoKeys(file, at, { kind: "steps", attrs: read.attrs, flags: read.flags }, {});
    item = buildSteps(file, at, body("step"), context.lessonId);
  } else throw new ContentError(file, at, read.name, "this container isn't a block; use note, facts, criteria, docs, weights or steps");
  return { item, end: read.end };
}

/** Read the block that starts on line `at`. The first opener that matches wins, in the order written here. */
function blockAt(file: string, lines: readonly string[], at: number, to: number, context: BlockContext): Parsed {
  const text = lines[at - 1] as string;
  const inline = (field: string, skip: number) => parseInline(file, at, field, text.slice(skip));
  if (matchFenceOpen(text)) return fence(file, lines, at);
  if (isContainerOpen(text)) return container(file, lines, at, context);
  if (text.startsWith(":::")) throw new ContentError(file, at, "container", "this ::: line opens or closes nothing; write \\::: for the text");
  if (text.startsWith("## ")) throw new ContentError(file, at, "section", "a ## section marker isn't allowed here");
  if (text.startsWith("### ")) return { item: heading(file, at, text.slice(4), context), end: at };
  if (text.startsWith("- ")) return list(file, lines, at, to, false);
  if (text.startsWith("1. ")) return list(file, lines, at, to, true);
  if (text.startsWith("|")) {
    const table = parseTable(file, lines, at, to);
    return { item: table.block, end: table.end };
  }
  if (text.startsWith("> ")) return { item: { kind: "quote", text: inline("quote", 2), line: at }, end: at };
  if (text.startsWith("Small: ")) return { item: { kind: "small", text: inline("small", 7), line: at }, end: at };
  const question = REVEAL.exec(text);
  if (question) return reveal(file, lines, at, to, question);
  const stepLine = context.section === "step" ? matchStepLine(text, at) : null;
  if (stepLine) return { item: stepLine, end: at };
  return { item: { kind: "paragraph", text: inline("paragraph", 0), line: at }, end: at };
}

function parseItems(file: string, lines: readonly string[], from: number, to: number, context: BlockContext): Item[] {
  const items: Item[] = [];
  let line = from;
  while (line <= to) {
    if ((lines[line - 1] ?? "") === "") {
      line += 1;
      continue;
    }
    const { item, end } = blockAt(file, lines, line, to, context);
    const kind: PlacedKind | "step-line" = item.kind === "diagram" ? item.variant : item.kind;
    if (kind !== "step-line" && !isAllowedIn(context.section, kind)) throw new ContentError(file, line, kind, `a ${kind} block isn't allowed in a ${context.section} section`);
    if (end > to) throw new ContentError(file, line, kind, "this block runs past the end of its section");
    if (end < to && lines[end] !== "") {
      throw new ContentError(file, end + 1, kind, kind === "paragraph" ? "paragraphs are one line; add a blank line" : `add a blank line after this ${kind} block`);
    }
    items.push(item);
    line = end + 1;
  }
  return items;
}

/**
 * Parse file lines `from` to `to` (1-based, both included) into blocks, and
 * check each against the table of where each block may go. `lines` is the whole
 * file, so every error carries the file's own line number.
 *
 * @throws ContentError on the first fault.
 */
export function parseBlocks(file: string, lines: readonly string[], from: number, to: number, context: BlockContext): Block[] {
  const blocks: Block[] = [];
  for (const item of parseItems(file, lines, from, to, context)) {
    if (item.kind === "step-line") throw new ContentError(file, item.line, "steps", `a "${item.key}: " line belongs inside :::steps`);
    blocks.push(item);
  }
  if (context.section === "stage" && blocks.length !== 1) {
    // A second paragraph is named on its own line. An empty section is named on the line before it, its `## ` marker.
    throw new ContentError(file, blocks[1]?.line ?? from - 1, "paragraph", "a stage section is exactly 1 paragraph");
  }
  return blocks;
}
