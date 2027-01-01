import type { ProgressList } from "@/progress/progress-types";
import { fileErrors, type ProgressFileError } from "./progress-file-errors";
import { ITEM_LINE, SECTIONS, TITLE_LINE } from "./progress-file-format";

/** The 3 lists as the file's lines give them, in file order, before the state validator sees them. */
export type RawLists = Readonly<Record<ProgressList, readonly string[]>>;

export type SectionsResult =
  | { readonly ok: true; readonly lists: RawLists }
  | { readonly ok: false; readonly error: ProgressFileError };

/** What the next line may be: the title, then note lines up to the first heading, then the items of section 0, 1 or 2. */
type Stage = "title" | "notes" | number;

/**
 * Read the Markdown body line by line. Blank lines are skipped. Every other
 * line must be the next thing the format allows: the title, note lines, then
 * the 3 headings in order, each followed by its `- <id>` lines. A heading
 * this version doesn't know, such as "## Quiz results", is rejected, and so
 * is a known heading that comes twice or out of order.
 */
export function parseProgressSections(lines: readonly string[], bodyStart: number): SectionsResult {
  const lists: Record<ProgressList, string[]> = { completedLessons: [], doneSteps: [], metCriteria: [] };
  let stage: Stage = "title";
  let open: string[] = [];

  for (const [offset, line] of lines.slice(bodyStart).entries()) {
    const bad: SectionsResult = { ok: false, error: fileErrors.badSection(bodyStart + offset + 1) };
    if (line === "") continue;

    if (stage === "title") {
      if (line !== TITLE_LINE) return bad;
      stage = "notes";
      continue;
    }
    if (stage === "notes" && line.startsWith("> ")) continue;

    const next = SECTIONS[stage === "notes" ? 0 : stage + 1];
    if (next !== undefined && line === next.heading) {
      stage = stage === "notes" ? 0 : stage + 1;
      open = lists[next.list];
      continue;
    }
    const item = stage === "notes" ? null : ITEM_LINE.exec(line);
    if (!item?.[1]) return bad;
    open.push(item[1]);
  }

  // The file ended before the last heading.
  if (stage !== SECTIONS.length - 1) return { ok: false, error: fileErrors.badSection(null) };
  return { ok: true, lists };
}
