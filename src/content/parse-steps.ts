import { ContentError } from "./content-errors.ts";
import { parseInline } from "./parse-inline.ts";
import type { Block, Step, StepItem, StepsBlock } from "./types.ts";

export type StepLineKey = "Step" | "Break" | "File" | "Sub" | "Check" | "Fix";

/** One `Step: `, `Break: `, `File: `, `Sub: `, `Check: ` or `Fix: ` line, before it's put in a step. */
export interface StepLine {
  readonly kind: "step-line";
  readonly key: StepLineKey;
  readonly text: string;
  readonly line: number;
}

interface OpenStep { readonly line: number; readonly title: string; readonly breakIt: boolean; readonly items: StepItem[] }

const STEP_LINE = /^(Step|Break|File|Sub|Check|Fix): (.*)$/;
const ITEM_KINDS: readonly string[] = ["paragraph", "command", "reveal", "note"];

/** The step line on file line `line`, or `null` when `text` isn't one. */
export function matchStepLine(text: string, line: number): StepLine | null {
  const match = STEP_LINE.exec(text);
  return match ? { kind: "step-line", key: match[1] as StepLineKey, text: match[2] as string, line } : null;
}

function isStepItem(block: Block): block is Extract<Block, StepItem> {
  return ITEM_KINDS.includes(block.kind);
}

/**
 * Group the parsed body of a `:::steps` container into steps. `Step: ` or
 * `Break: ` opens a step. `Fix: ` is its last line and closes it. Ids are
 * `K-sN`, by position. The number of `Check: ` lines is left to validator rule V6.
 *
 * @throws ContentError on content outside a step, a step with no `Fix: `, or a block a step can't hold.
 */
export function buildSteps(file: string, at: number, items: readonly (Block | StepLine)[], lessonId: string | null): StepsBlock {
  if (lessonId === null) throw new ContentError(file, at, "steps", "steps belong to a lesson");
  const steps: Step[] = [];
  let open: OpenStep | null = null;
  for (const item of items) {
    const opens = item.kind === "step-line" && (item.key === "Step" || item.key === "Break");
    if (opens) {
      if (open) throw new ContentError(file, open.line, "steps", 'this step has no "Fix: " line; it must be the step\'s last line');
      open = { line: item.line, title: item.text, breakIt: item.key === "Break", items: [] };
    } else if (!open) {
      const detail = steps.length === 0 ? 'the first line inside :::steps is "Step: " or "Break: "' : '"Fix: " is the step\'s last line; start the next step with "Step: " or "Break: "';
      throw new ContentError(file, item.line, "steps", detail);
    } else if (item.kind !== "step-line") {
      if (!isStepItem(item)) throw new ContentError(file, item.line, item.kind, "this block isn't allowed inside a step");
      open.items.push(item);
    } else if (item.key === "Fix") {
      const fix = parseInline(file, item.line, "Fix", item.text);
      steps.push({ id: `${lessonId}-s${steps.length + 1}`, title: open.title, breakIt: open.breakIt, items: open.items, fix, line: open.line });
      open = null;
    } else if (item.key === "File") {
      open.items.push({ kind: "file-ref", fileId: item.text, line: item.line });
    } else if (item.key === "Sub") {
      open.items.push({ kind: "sub-label", text: item.text, line: item.line });
    } else {
      open.items.push({ kind: "check", text: parseInline(file, item.line, "Check", item.text), line: item.line });
    }
  }
  if (open) throw new ContentError(file, open.line, "steps", 'this step has no "Fix: " line; it must be the step\'s last line');
  return { kind: "steps", steps, line: at };
}
