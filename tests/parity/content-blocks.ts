import { createHash } from "node:crypto";
import type { Block, CommandBlock, CriteriaBlock, InlineText, StepItem, StepsBlock } from "@/content/types";
import { inlineText, linkTargets } from "./content-inline";

/** A block that gets 1 entry in a block list. Steps and criteria have lists of their own. */
export type EntryBlock = Exclude<Block, StepsBlock | CriteriaBlock>;

/** SHA-256 of the text's UTF-8 bytes, in hex. */
export function hashText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** The parts of a hash, 1 per line. A part never holds a newline: prose is 1 line, and code enters as its hash. */
export function hashParts(parts: readonly string[]): string {
  const broken = parts.find((part) => part.includes("\n"));
  if (broken !== undefined) throw new Error(`a hashed part holds a newline: ${JSON.stringify(broken.slice(0, 40))}`);
  return hashText(parts.join("\n"));
}

const commandPart = (command: CommandBlock | null): string => (command ? `command:${command.lang}:${hashText(command.code)}` : "");

/** The parts of a block after its kind, in the order the manifest fixes. */
function blockParts(block: EntryBlock | Extract<StepItem, { kind: "check" }>): string[] {
  switch (block.kind) {
    case "paragraph":
    case "small":
    case "quote":
    case "check":
      return [inlineText(block.text)];
    case "heading":
      return [block.text, block.anchor ?? ""];
    case "list":
      return [block.ordered ? "ordered" : "unordered", ...block.items.map(inlineText)];
    case "docs":
      return block.items.flatMap((item) => [inlineText([item.link]), item.after]);
    case "table":
      return [
        String(block.head.length),
        ...block.head.map(inlineText),
        ...block.rows.flatMap((row) => (row.kind === "row" ? ["row", ...row.cells.map(inlineText)] : ["group", inlineText(row.text)])),
      ];
    case "note":
      return [block.variant, block.title, inlineText(block.text), commandPart(block.command)];
    case "facts":
      return block.rows.flatMap((row) => [row.term, inlineText(row.text)]);
    case "reveal":
      return [block.variant, inlineText(block.question), inlineText(block.answer)];
    case "command":
      return [block.lang, hashText(block.code)];
    case "diagram":
      return [block.variant, block.title ?? "", hashText(block.code)];
    case "weights":
      return block.rows.flatMap((row) => [row.label, String(row.bar), row.value]);
  }
}

/** A block's manifest entry: `<kind>:<hash of the kind and the parts>`. */
export function blockEntry(block: EntryBlock): string {
  return `${block.kind}:${hashParts([block.kind, ...blockParts(block)])}`;
}

/** A step item's entry. A file line is written in clear, and a sub-label is the hash of its text alone. */
export function stepItemEntry(item: StepItem): string {
  if (item.kind === "file-ref") return `file-ref:${item.fileId}`;
  if (item.kind === "sub-label") return `sub-label:${hashText(item.text)}`;
  if (item.kind === "check") return `check:${hashParts(["check", ...blockParts(item)])}`;
  return blockEntry(item);
}

/** Every line of prose a block or step item holds, in document order. A file line counts as a link to its file. */
function proseOf(block: Block | StepItem): (InlineText | string)[] {
  switch (block.kind) {
    case "paragraph":
    case "small":
    case "quote":
    case "check":
    case "note":
      return [block.text];
    case "list":
      return [...block.items];
    case "docs":
      return block.items.map((item) => [item.link]);
    case "table":
      return [...block.head, ...block.rows.flatMap((row) => (row.kind === "row" ? row.cells : [row.text]))];
    case "facts":
      return block.rows.map((row) => row.text);
    case "reveal":
      return [block.question, block.answer];
    case "criteria":
      return block.items.map((item) => item.text);
    case "steps":
      return block.steps.flatMap((step) => [...step.items.flatMap(proseOf), step.fix]);
    case "file-ref":
      return [`file:${block.fileId}`];
    default:
      return [];
  }
}

/** Every link target in a run of blocks, in document order. */
export function blockLinks(blocks: readonly Block[]): string[] {
  return blocks.flatMap(proseOf).flatMap((prose) => (typeof prose === "string" ? [prose] : linkTargets(prose)));
}

/** Every code text in a run of blocks, in document order: commands, a note's command and diagrams. */
export function blockCode(blocks: readonly (Block | StepItem)[]): string[] {
  return blocks.flatMap((block) => {
    if (block.kind === "command" || block.kind === "diagram") return [block.code];
    if (block.kind === "note") return block.command ? [block.command.code] : [];
    return block.kind === "steps" ? blockCode(block.steps.flatMap((step) => step.items)) : [];
  });
}
