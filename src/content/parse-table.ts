import { ContentError } from "./content-errors.ts";
import { parseInline } from "./parse-inline.ts";
import type { InlineText, TableBlock, TableGroupRow, TableRow } from "./types.ts";

/**
 * Split a table row on each `|` that isn't preceded by `\` and isn't inside a
 * code span. The row starts and ends with `|`. Cells come back trimmed.
 *
 * @throws ContentError when the row doesn't end with `|` or has no cell.
 */
export function splitTableRow(file: string, line: number, text: string): string[] {
  const cells: string[] = [];
  let start = 1;
  let position = 1;
  while (position < text.length) {
    const char = text[position];
    if (char === "\\") {
      position += 2;
    } else if (char === "`") {
      const mark = text[position + 1] === "`" ? "``" : "`";
      const close = text.indexOf(mark, position + mark.length);
      // An unclosed span is the inline parser's error to report.
      position = close === -1 ? position + mark.length : close + mark.length;
    } else if (char === "|") {
      cells.push(text.slice(start, position).trim());
      start = position + 1;
      position += 1;
    } else {
      position += 1;
    }
  }
  if (!text.startsWith("|") || start !== text.length || cells.length === 0) {
    throw new ContentError(file, line, "table", "a table row starts and ends with |");
  }
  return cells;
}

/** One cell as inline text. An empty cell is an empty list. */
function cell(file: string, line: number, text: string): InlineText {
  return text === "" ? [] : parseInline(file, line, "table", text);
}

/** A body row, or a `|= text |` group row that spans every column. */
function bodyRow(file: string, line: number, text: string): TableRow | TableGroupRow {
  if (!text.startsWith("|=")) {
    return { kind: "row", cells: splitTableRow(file, line, text).map((part) => cell(file, line, part)) };
  }
  const parts = splitTableRow(file, line, `|${text.slice(2)}`);
  const [only] = parts;
  if (parts.length !== 1 || !only) throw new ContentError(file, line, "table", 'a group row is "|= text |", with 1 cell');
  return { kind: "group", text: parseInline(file, line, "table", only) };
}

/**
 * Read the table whose header row is file line `at`: a header row, a
 * separator with 1 `---` per column, then body rows and group rows, on
 * consecutive lines up to `to`. Row lengths are left to validator rule V19.
 *
 * @throws ContentError on a bad row or a separator that doesn't match the header.
 */
export function parseTable(file: string, lines: readonly string[], at: number, to: number): { readonly block: TableBlock; readonly end: number } {
  const head = splitTableRow(file, at, lines[at - 1] ?? "").map((part) => cell(file, at, part));
  const separator = lines[at] ?? "";
  const dashes = at < to && separator.startsWith("|") ? splitTableRow(file, at + 1, separator) : [];
  if (dashes.length !== head.length || dashes.some((part) => part !== "---")) {
    throw new ContentError(file, at + 1, "table", `line 2 of a table is the separator, with 1 --- for each of the ${head.length} columns`);
  }
  const rows: (TableRow | TableGroupRow)[] = [];
  let end = at + 1;
  while (end < to && (lines[end] as string).startsWith("|")) {
    end += 1;
    rows.push(bodyRow(file, end, lines[end - 1] as string));
  }
  return { block: { kind: "table", head, rows, line: at }, end };
}
