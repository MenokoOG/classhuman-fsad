import { ContentError } from "./content-errors.ts";
import { expectFences, fenceLineSet } from "./source-file.ts";
import type { Block, BlockSection } from "./types.ts";

/** File lines `from` to `to`, both 1-based and both included. Empty when `to` is `from - 1`. */
export interface LineRange { readonly from: number; readonly to: number }

/** A block kind as the table of where each block may go names it: a diagram is a layout or a flow. */
export type PlacedKind = Exclude<Block["kind"], "diagram"> | "layout" | "flow";

const MARKER = "## ";

/** The row of the context table for each section: which blocks may sit there. */
const ALLOWED: Readonly<Record<BlockSection, readonly PlacedKind[]>> = {
  teach: ["paragraph", "small", "heading", "list", "facts", "docs", "table", "note", "weights", "quote", "command", "layout", "flow", "reveal"],
  steps: ["paragraph", "small", "heading", "list", "note", "reveal", "command", "steps", "criteria"],
  step: ["paragraph", "command", "reveal", "note"],
  note: ["paragraph", "command"],
  page: ["paragraph", "small", "heading", "list", "table", "note", "quote", "flow", "facts", "docs"],
  stage: ["paragraph"],
};

/** True when a block of `kind` may sit in `section`. */
export function isAllowedIn(section: BlockSection, kind: PlacedKind): boolean {
  return ALLOWED[section].includes(kind);
}

/**
 * Split a body into its `## ` sections. The body starts on file line `from`.
 * The names must come in the order `required` then `optional`, each at most
 * once, with only blank lines before the first. A `## ` line inside a fence is
 * code, not a marker.
 *
 * @returns each section found, with the lines between its marker and the next.
 * @throws ContentError naming the unknown, repeated, misplaced or missing section, or a broken fence at its opening line.
 */
export function splitSections<Name extends string>(
  file: string,
  lines: readonly string[],
  from: number,
  required: readonly Name[],
  optional: readonly Name[] = [],
): ReadonlyMap<Name, LineRange> {
  const names: readonly Name[] = [...required, ...optional];
  expectFences(file, lines);
  const fenced = fenceLineSet(lines);
  const starts: { readonly name: Name; readonly line: number }[] = [];
  let position = -1;
  for (let line = from; line <= lines.length; line += 1) {
    const text = lines[line - 1] as string;
    if (fenced.has(line) || text === "") continue;
    if (!text.startsWith(MARKER)) {
      if (starts.length === 0) throw new ContentError(file, line, "section", `the body starts with the "${MARKER}${names[0] ?? ""}" section`);
      continue;
    }
    const index = names.findIndex((name) => name === text.slice(MARKER.length));
    const name = names[index];
    if (name === undefined) throw new ContentError(file, line, "section", `unknown section "${text}"; the sections here are ${names.join(", ")}`);
    if (starts.some((start) => start.name === name)) throw new ContentError(file, line, name, "this section is written twice");
    if (index < position) throw new ContentError(file, line, name, `sections come in this order: ${names.join(", ")}`);
    position = index;
    starts.push({ name, line });
  }
  const sections = new Map<Name, LineRange>();
  starts.forEach((start, index) => {
    sections.set(start.name, { from: start.line + 1, to: (starts[index + 1]?.line ?? lines.length + 1) - 1 });
  });
  for (const name of required) {
    if (!sections.has(name)) throw new ContentError(file, 0, name, `the "${MARKER}${name}" section is missing`);
  }
  return sections;
}
