import { ContentError } from "./content-errors.ts";
import { isCommandLang } from "./language-map.ts";
import { placedBlocks } from "./walk-course.ts";
import type { Block, Course } from "./types.ts";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VARIANTS: readonly string[] = ["plain", "warn", "pause"];

/** How many rows a row block holds, or `null` for a block with no rows. */
function rowCount(block: Block): number | null {
  if (block.kind === "facts" || block.kind === "weights") return block.rows.length;
  if (block.kind === "criteria" || block.kind === "docs") return block.items.length;
  return null;
}

/** The faults of 1 block that need nothing but the block: rules V14 and V19 to V22. */
function blockFaults(file: string, block: Block): ContentError[] {
  const fault = (rule: string, detail: string, line: number = block.line): ContentError => new ContentError(file, line, rule, detail);
  const errors: ContentError[] = [];
  if (rowCount(block) === 0) errors.push(fault("V21", `a ${block.kind} block has 1 or more rows`));
  if (block.kind === "command" && !isCommandLang(block.lang)) errors.push(fault("V14", `a cmd fence's lang is bash or python, not "${block.lang}"`));
  if (block.kind === "note") {
    if (!VARIANTS.includes(block.variant)) errors.push(fault("V20", `a note is plain, warn or pause, not "${block.variant}"`));
    if (block.title === "") errors.push(fault("V20", "the note has no title"));
  }
  if (block.kind === "table") {
    if (!block.rows.some((row) => row.kind === "row")) errors.push(fault("V19", "the table has no body row"));
    block.rows.forEach((row, index) => {
      if (row.kind === "row" && row.cells.length !== block.head.length) {
        errors.push(fault("V19", `this row has ${row.cells.length} ${row.cells.length === 1 ? "cell" : "cells"} and the header has ${block.head.length}`, block.line + 2 + index));
      }
    });
  }
  if (block.kind === "weights") {
    block.rows.forEach((row, index) => {
      if (!Number.isInteger(row.bar) || row.bar < 0 || row.bar > 100) errors.push(fault("V22", `a bar is a whole number from 0 to 100, not ${row.bar}`, block.line + 1 + index));
    });
  }
  return errors;
}

/** The rules about single blocks, wherever they sit: V14, V19 to V22, and V25 for heading anchors. */
export function validateBlocks(course: Course): ContentError[] {
  const errors: ContentError[] = [];
  const anchors = new Map<string, Set<string>>();
  for (const { file, block } of placedBlocks(course)) {
    errors.push(...blockFaults(file, block));
    if (block.kind !== "heading" || block.anchor === null) continue;
    const onPage = anchors.get(file) ?? new Set<string>();
    anchors.set(file, onPage);
    if (!SLUG.test(block.anchor)) errors.push(new ContentError(file, block.line, "V25", `the anchor "${block.anchor}" isn't a lowercase slug`));
    else if (onPage.has(block.anchor)) errors.push(new ContentError(file, block.line, "V25", `the anchor "${block.anchor}" is used twice on this page`));
    onPage.add(block.anchor);
  }
  return errors;
}
