import { describe, expect, it } from "vitest";
import { parseTable, splitTableRow } from "@/content/parse-table";
import { contentError, FILE, linesOf } from "../../fixtures/content/helpers";

const split = (row: string) => splitTableRow(FILE, 5, row);
const table = (written: string, at = 1) => {
  const lines = linesOf(written);
  return parseTable(FILE, lines, at, lines.length);
};
const text = (value: string) => [{ kind: "text", text: value }];

describe("splitTableRow", () => {
  it("splits on each pipe and trims each cell", () => {
    expect(split("| Head A |Head B|   C   |")).toEqual(["Head A", "Head B", "C"]);
  });

  it("keeps empty cells", () => {
    expect(split("|  | Vertex |")).toEqual(["", "Vertex"]);
    expect(split("|||")).toEqual(["", ""]);
    expect(split("| a |  |")).toEqual(["a", ""]);
  });

  it("doesn't split on a pipe that follows a backslash", () => {
    expect(split("| a \\| b | c |")).toEqual(["a \\| b", "c"]);
  });

  it("doesn't split on a pipe inside a code span", () => {
    expect(split("| `a | b` | c |")).toEqual(["`a | b`", "c"]);
    expect(split("| ``a ` | b`` | c |")).toEqual(["``a ` | b``", "c"]);
  });

  it("splits on a pipe after an escaped backtick, which opens no code span", () => {
    expect(split("| a \\` b | c ` d |")).toEqual(["a \\` b", "c ` d"]);
  });

  it("splits again after an escaped backslash", () => {
    expect(split("| a \\\\| b |")).toEqual(["a \\\\", "b"]);
  });

  it("leaves an unclosed code span for the inline parser to report", () => {
    expect(split("| a | `b |")).toEqual(["a", "`b"]);
    expect(contentError(() => parseTable(FILE, ["| a | `b |", "|---|---|"], 1, 2))).toMatchObject({ line: 1, field: "table" });
  });

  it.each(["| a | b", "| a \\|", "|", "a | b |"])("rejects %j, which has no closing pipe or no cell", (row) => {
    expect(contentError(() => split(row))).toMatchObject({ file: FILE, line: 5, field: "table" });
  });
});

describe("parseTable", () => {
  it("reads the header, body rows and a group row", () => {
    const read = table("| Track A (Python) | Track B (TypeScript) |\n|---|---|\n| A person asks | A job is **saved** |\n|= Domain 1 |\n| One request | `a` |\n");
    expect(read.end).toBe(5);
    expect(read.block).toEqual({
      kind: "table",
      line: 1,
      head: [text("Track A (Python)"), text("Track B (TypeScript)")],
      rows: [
        { kind: "row", cells: [text("A person asks"), [{ kind: "text", text: "A job is " }, { kind: "strong", children: [{ kind: "text", text: "saved" }] }]] },
        { kind: "group", text: text("Domain 1") },
        { kind: "row", cells: [text("One request"), [{ kind: "code", text: "a" }]] },
      ],
    });
  });

  it("reads an empty header cell as an empty list", () => {
    const read = table("|  | Vertex | Bedrock |\n|---|---|---|\n| Auth |  | IAM |\n");
    expect(read.block.head).toEqual([[], text("Vertex"), text("Bedrock")]);
    expect(read.block.rows).toEqual([{ kind: "row", cells: [text("Auth"), [], text("IAM")] }]);
  });

  it("reads an escaped pipe as a literal pipe, and a pipe in a code span as code", () => {
    const read = table("| a |\n|---|\n| one \\| two |\n| `x | y` |\n");
    expect(read.block.rows).toEqual([
      { kind: "row", cells: [text("one | two")] },
      { kind: "row", cells: [[{ kind: "code", text: "x | y" }]] },
    ]);
  });

  it("stops at the first line that isn't a row, and at the end of its range", () => {
    expect(table("| a |\n|---|\n| b |\n\n| c |\n").end).toBe(3);
    const lines = linesOf("| a |\n|---|\n| b |\n| c |\n");
    expect(parseTable(FILE, lines, 1, 3).end).toBe(3);
  });

  it("reads a table with no body row, and rows of any length, which rule V19 reports later", () => {
    expect(table("| a | b |\n|---|---|\n").block.rows).toEqual([]);
    expect(table("| a | b |\n|---|---|\n| only one |\n").block.rows).toHaveLength(1);
  });

  it("accepts spaces in the separator", () => {
    expect(table("| a | b |\n| --- | --- |\n| c | d |\n").end).toBe(3);
  });

  it.each([
    ["| a | b |\n", "no separator"],
    ["| a | b |\n|---|\n| c | d |\n", "a separator with too few columns"],
    ["| a | b |\n|---|---|---|\n", "a separator with too many columns"],
    ["| a | b |\n|:--|--:|\n", "alignment marks"],
    ["| a | b |\n|----|---|\n", "4 dashes"],
    ["| a | b |\ntext\n", "text where the separator goes"],
  ])("rejects %j at line 2 (%s)", (written) => {
    expect(contentError(() => table(written))).toMatchObject({ line: 2, field: "table" });
  });

  it("reports a bad body row, cell or group row at its own line", () => {
    expect(contentError(() => table("\n\n| a |\n|---|\n| b |\n| c\n", 3))).toMatchObject({ line: 6, field: "table" });
    expect(contentError(() => table("| a |\n|---|\n| a lone * star |\n"))).toMatchObject({ line: 3, field: "table" });
    expect(contentError(() => table("| a | b |\n|---|---|\n|= one | two |\n"))).toMatchObject({ line: 3, field: "table" });
    expect(contentError(() => table("| a |\n|---|\n|= |\n"))).toMatchObject({ line: 3, field: "table" });
    expect(contentError(() => table("| a * |\n|---|\n"))).toMatchObject({ line: 1, field: "table" });
  });
});
