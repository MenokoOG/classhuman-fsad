import { describe, expect, it } from "vitest";
import {
  criteriaBlock, docsBlock, factsBlock, isContainerOpen, noteBlock, parseContainer, weightsBlock,
} from "@/content/parse-container";
import { contentError, FILE, linesOf } from "../../fixtures/content/helpers";

const container = (text: string, at = 1) => parseContainer(FILE, linesOf(text), at);
const text = (value: string) => ({ kind: "text", text: value });

describe("parseContainer", () => {
  it("returns the name, attributes, flags, rows with their lines, and the closing line", () => {
    const read = container('intro\n\n:::note warn title="This step spends money"\nOne paragraph.\n:::\nafter\n', 3);
    expect(read).toMatchObject({ line: 3, name: "note", rows: [{ line: 4, text: "One paragraph." }], blankLines: [], end: 5 });
    expect([...read.attrs]).toEqual([["title", "This step spends money"]]);
    expect([...read.flags]).toEqual(["warn"]);
  });

  it("reads the rows of a map container, for the course file", () => {
    const read = container(":::map\nRow: Core | wake-the-rookery\nRow: Cloud | north-relay, east-relay\n:::\n");
    expect(read.name).toBe("map");
    expect(read.rows).toEqual([{ line: 2, text: "Row: Core | wake-the-rookery" }, { line: 3, text: "Row: Cloud | north-relay, east-relay" }]);
  });

  it("lists blank lines apart from rows", () => {
    const read = container(":::finder\nSituation: A\nHit: m1 | T | B\n\nSituation: C\nHit: m2 | T | B\n:::\n");
    expect(read.rows.map((row) => row.line)).toEqual([2, 3, 5, 6]);
    expect(read.blankLines).toEqual([4]);
    expect(read.end).toBe(7);
  });

  it("closes the innermost container first", () => {
    const read = container(':::steps\nStep: A\n\n:::note title="T"\nText.\n:::\n\nFix: B\n:::\n');
    expect(read.end).toBe(9);
    expect(read.rows.map((row) => row.line)).toEqual([2, 4, 5, 6, 8]);
  });

  it("doesn't read a ::: line inside a fence as a close", () => {
    const read = container(':::steps\n```cmd lang="bash"\n:::\n:::note\n\n```\n:::\n');
    expect(read.end).toBe(7);
    expect(read.rows.map((row) => row.line)).toEqual([2, 3, 4, 5, 6]);
    expect(read.blankLines).toEqual([]);
  });

  it("reports an unclosed container at its opening line", () => {
    const error = contentError(() => container("a\n:::facts\nBuild :: x\n", 2));
    expect(error).toMatchObject({ file: FILE, line: 2, field: "facts" });
    expect(error.detail).toContain("never closed");
  });

  it("reports the outer container when only the inner one is closed", () => {
    expect(contentError(() => container(':::steps\n:::note title="T"\nText.\n:::\n'))).toMatchObject({ line: 1, field: "steps" });
  });

  it("reports an unclosed fence inside it at the fence's line", () => {
    expect(contentError(() => container(":::steps\n```cmd\nls\n:::\n"))).toMatchObject({ line: 2, field: "fence" });
  });

  it("reports a line that opens no container, and a bad info text", () => {
    expect(contentError(() => container("text\n"))).toMatchObject({ line: 1, field: "container" });
    expect(contentError(() => container(":::\n"))).toMatchObject({ line: 1, field: "container" });
    expect(contentError(() => container(":::note title=x\n:::\n"))).toMatchObject({ line: 1, field: "note" });
  });

  it("knows an opening line", () => {
    expect(isContainerOpen(":::facts")).toBe(true);
    expect(isContainerOpen(':::note warn title="x"')).toBe(true);
    for (const line of [":::", "::: facts", ":::Facts", "::facts", " :::facts"]) expect(isContainerOpen(line)).toBe(false);
  });
});

describe("factsBlock", () => {
  it("gives each row a kind from its exact term", () => {
    const block = factsBlock(FILE, container(":::facts\nBuild :: One adapter.\nTest :: It runs.\nNot tested :: A live call.\nnot tested :: lower case.\nCost :: Ask :: twice.\n:::\n"));
    expect(block).toEqual({
      kind: "facts",
      line: 1,
      rows: [
        { term: "Build", kind: "build", text: [text("One adapter.")] },
        { term: "Test", kind: "test", text: [text("It runs.")] },
        { term: "Not tested", kind: "not-tested", text: [text("A live call.")] },
        { term: "not tested", kind: "other", text: [text("lower case.")] },
        { term: "Cost", kind: "other", text: [text("Ask :: twice.")] },
      ],
    });
  });

  it("reads an empty container, which rule V21 reports later", () => {
    expect(factsBlock(FILE, container(":::facts\n:::\n")).rows).toEqual([]);
  });

  it.each([
    [":::facts\nBuild :: ok\nNo separator\n:::\n", 3],
    [":::facts\n :: no term\n:::\n", 2],
    [":::facts\nBuild ::no space\n:::\n", 2],
    [":::facts\nBuild :: ok\n\nTest :: after a blank line\n:::\n", 3],
    [":::facts\nBuild :: a lone * star\n:::\n", 2],
    [':::facts title="x"\nBuild :: ok\n:::\n', 1],
    [":::facts wide\nBuild :: ok\n:::\n", 1],
  ])("rejects %j at line %i", (written, line) => {
    expect(contentError(() => factsBlock(FILE, container(written)))).toMatchObject({ line, field: "facts" });
  });
});

describe("criteriaBlock", () => {
  it("gives each box an id from its position", () => {
    const block = criteriaBlock(FILE, container(":::criteria\n- I can swap models.\n- The tests run with `no` network.\n:::\n"), "capstone");
    expect(block.items.map((item) => item.id)).toEqual(["capstone-c1", "capstone-c2"]);
    expect(block.items[1]?.text).toEqual([text("The tests run with "), { kind: "code", text: "no" }, text(" network.")]);
    expect(block.line).toBe(1);
  });

  it("rejects a row with no dash, a blank line, and a file that isn't a lesson", () => {
    expect(contentError(() => criteriaBlock(FILE, container(":::criteria\n- ok\nno dash\n:::\n"), "m1"))).toMatchObject({ line: 3, field: "criteria" });
    expect(contentError(() => criteriaBlock(FILE, container(":::criteria\n- ok\n\n- two\n:::\n"), "m1"))).toMatchObject({ line: 3, field: "criteria" });
    expect(contentError(() => criteriaBlock(FILE, container(":::criteria\n- ok\n:::\n"), null))).toMatchObject({ line: 1, field: "criteria" });
  });
});

describe("docsBlock", () => {
  it("reads a link, and the plain text after it", () => {
    const block = docsBlock(FILE, container(":::docs\n- [node:sqlite](https://nodejs.org/api/sqlite.html)\n- [A `code` course](https://example.com/c) (course)\n:::\n"));
    expect(block.items).toEqual([
      { link: { kind: "link", target: { kind: "https", url: "https://nodejs.org/api/sqlite.html" }, children: [text("node:sqlite")] }, after: "" },
      { link: { kind: "link", target: { kind: "https", url: "https://example.com/c" }, children: [text("A "), { kind: "code", text: "code" }, text(" course")] }, after: " (course)" },
    ]);
  });

  it.each([
    [":::docs\n- plain text\n:::\n", "no link"],
    [":::docs\n- [x](lesson:m1)\n:::\n", "an in-course link"],
    [":::docs\n- see [x](https://example.com)\n:::\n", "text before the link"],
    [":::docs\n- [x](https://example.com) and `code`\n:::\n", "code after the link"],
    [":::docs\n- [x](https://example.com) then [y](https://example.org)\n:::\n", "2 links"],
    [":::docs\n- [x](https://example.com) **bold**\n:::\n", "strong after the link"],
    [":::docs\n[x](https://example.com)\n:::\n", "no dash"],
  ])("rejects %j (%s)", (written) => {
    expect(contentError(() => docsBlock(FILE, container(written)))).toMatchObject({ line: 2, field: "docs" });
  });
});

describe("weightsBlock", () => {
  it("reads label, bar and value", () => {
    const block = weightsBlock(FILE, container(":::weights\n3. Computer vision | 42 | 10 to 15%\nAll | 0 | none\n:::\n"));
    expect(block.rows).toEqual([{ label: "3. Computer vision", bar: 42, value: "10 to 15%" }, { label: "All", bar: 0, value: "none" }]);
  });

  it("leaves the 0 to 100 range to rule V22", () => {
    expect(weightsBlock(FILE, container(":::weights\nA | 250 | x\n:::\n")).rows[0]?.bar).toBe(250);
  });

  it.each(["A | 42", "A | 42 | x | y", "A | 4.2 | x", "A | -4 | x", "A | wide | x", "A |42| x", " | 42 | x", "A | 42 | "])("rejects the row %j", (row) => {
    expect(contentError(() => weightsBlock(FILE, container(`:::weights\n${row}\n:::\n`)))).toMatchObject({ line: 2, field: "weights" });
  });
});

describe("noteBlock", () => {
  const paragraph = { kind: "paragraph", text: [{ kind: "text", text: "One paragraph." }], line: 2 } as const;
  const command = { kind: "command", lang: "bash", code: "git status", line: 4 } as const;

  it("builds each variant", () => {
    expect(noteBlock(FILE, container(':::note title="Pro tip"\n:::\n'), [paragraph])).toEqual({ kind: "note", variant: "plain", title: "Pro tip", text: paragraph.text, command: null, line: 1 });
    expect(noteBlock(FILE, container(':::note warn title="W"\n:::\n'), [paragraph]).variant).toBe("warn");
    expect(noteBlock(FILE, container(':::note pause title="P"\n:::\n'), [paragraph, command])).toMatchObject({ variant: "pause", command });
  });

  it("rejects a missing title, an unknown flag and 2 variants", () => {
    expect(contentError(() => noteBlock(FILE, container(":::note\n:::\n"), [paragraph])).detail).toContain('"title" attribute is missing');
    expect(contentError(() => noteBlock(FILE, container(':::note loud title="x"\n:::\n'), [paragraph])).detail).toContain("unknown flag");
    expect(contentError(() => noteBlock(FILE, container(':::note warn pause title="x"\n:::\n'), [paragraph]))).toMatchObject({ line: 1, field: "note" });
  });

  it.each([
    ["an empty body", []],
    ["a command first", [command, paragraph]],
    ["2 paragraphs", [paragraph, paragraph]],
    ["2 commands", [paragraph, command, command]],
  ])("rejects %s", (_name, body) => {
    expect(contentError(() => noteBlock(FILE, container(':::note title="x"\n:::\n'), body)).detail).toBe("a note holds 1 paragraph, then at most 1 cmd fence");
  });
});
