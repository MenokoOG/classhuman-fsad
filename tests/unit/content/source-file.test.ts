import { describe, expect, it } from "vitest";
import { expectFences, fenceLineSet, fenceOpenLines, matchFenceOpen, readFence, readSourceFile } from "@/content/source-file";
import { contentError, FILE, linesOf } from "../../fixtures/content/helpers";

describe("readSourceFile", () => {
  it("splits into lines, and the final newline adds no empty line", () => {
    const source = readSourceFile(FILE, "---\nkind: page\n---\n");
    expect(source).toMatchObject({ file: FILE, text: "---\nkind: page\n---\n", lines: ["---", "kind: page", "---"] });
    expect(source.fenceLines.size).toBe(0);
  });

  it("normalizes nothing, so the text checks can see each fault", () => {
    expect(readSourceFile(FILE, "a\r\nb").lines).toEqual(["a\r", "b"]);
    expect(readSourceFile(FILE, "a\n\n").lines).toEqual(["a", ""]);
    expect(readSourceFile(FILE, "").lines).toEqual([]);
  });

  it("marks every line of a fence, open and close included", () => {
    const source = readSourceFile(FILE, "text\n```cmd lang=\"bash\"\nls\n\n```\nafter\n");
    expect([...source.fenceLines]).toEqual([2, 3, 4, 5]);
  });

  it("closes a fence only on the exact opening backticks", () => {
    const source = readSourceFile(FILE, "````file id=\"f-a-1\"\n```bash\nx\n```\n````\nafter\n");
    expect([...source.fenceLines]).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([
    ["the next fence's opening line", "a\n```cmd\nb\n\ntext\n\n```flow\nc\n```\nafter\n"],
    ["a closing line with a trailing space", "a\n```cmd\nb\n``` \ntext\n\n```flow\nc\n```\nafter\n"],
    ["a closing line with 1 backtick too many", "a\n```cmd\nb\n````\ntext\n\n```flow\nc\n```\nafter\n"],
  ])("treats a fence that holds %s as running to the end of the file", (_name, text) => {
    expect([...readSourceFile(FILE, text).fenceLines]).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("treats an unclosed fence as running to the end of the file", () => {
    expect([...readSourceFile(FILE, "a\n```cmd\nb\nc\n").fenceLines]).toEqual([2, 3, 4]);
  });

  it("finds 2 fences and the text between them", () => {
    expect([...fenceLineSet(linesOf("```cmd\na\n```\n\ntext\n\n```flow\nb\n```\n"))]).toEqual([1, 2, 3, 7, 8, 9]);
  });
});

describe("fenceOpenLines", () => {
  it("names the opening line of every fence, and no line inside one", () => {
    expect([...fenceOpenLines(linesOf("```cmd\na\n```\n```flow\nb\n```\n\n````cmd\n```x\n````\n"))]).toEqual([1, 4, 8]);
    expect([...fenceOpenLines(linesOf("text\n"))]).toEqual([]);
  });

  it("names the opening line of an unclosed fence, and nothing after it", () => {
    expect([...fenceOpenLines(linesOf("a\n```cmd\nb\n```flow\nc\n"))]).toEqual([2]);
  });
});

describe("expectFences", () => {
  it("passes a file whose fences all close", () => {
    expect(() => expectFences(FILE, linesOf("a\n```cmd\nb\n```\n\n````flow\n```\n````\n"))).not.toThrow();
    expect(() => expectFences(FILE, [])).not.toThrow();
  });

  it("reports the first broken fence at its opening line", () => {
    const lines = linesOf("a\n```cmd\nb\n```\n\n```flow\nc\n\n## Steps\n\n```cmd\nd\n```\n");
    const error = contentError(() => expectFences(FILE, lines));
    expect(error).toMatchObject({ file: FILE, line: 6, field: "fence" });
    expect(error.detail).toBe("this fence holds 3 or more backticks in a row on line 11: its closing line is missing or mistyped, or it needs at least 4 backticks");
    expect(contentError(() => expectFences(FILE, linesOf("a\n```cmd\nb\n"))).detail).toContain("never closed");
  });
});

describe("matchFenceOpen", () => {
  it("reads the backticks and the info text", () => {
    expect(matchFenceOpen('```cmd lang="bash"')).toEqual({ ticks: "```", info: 'cmd lang="bash"' });
    expect(matchFenceOpen("`````flow")).toEqual({ ticks: "`````", info: "flow" });
  });

  it.each(["```", "``cmd", "``` cmd", "```Cmd", "```cmd\tx", " ```cmd", "text"])("doesn't open on %j", (text) => {
    expect(matchFenceOpen(text)).toBeNull();
  });
});

describe("readFence", () => {
  it("keeps the content byte for byte", () => {
    const lines = linesOf("```cmd\n  two spaces\n\ttab\n:::\n## Not a section\n---\n${x} <script>\n```\n");
    expect(readFence(FILE, lines, 1)).toEqual({ line: 1, end: 8, info: "cmd", code: "  two spaces\n\ttab\n:::\n## Not a section\n---\n${x} <script>" });
  });

  it("ends the code with a newline when the last content line is empty", () => {
    expect(readFence(FILE, linesOf("```cmd\na\n\n```\n"), 1).code).toBe("a\n");
    expect(readFence(FILE, linesOf("```cmd\na\n```\n"), 1).code).toBe("a");
  });

  it("keeps a shorter backtick run as content", () => {
    expect(readFence(FILE, linesOf("````cmd\n```\nuse ``` here\n````\n"), 1).code).toBe("```\nuse ``` here");
  });

  it.each([
    ["the next fence's opening line", "```cmd\na\n\ntext\n\n```flow\nb\n```\n", 6, 4],
    ["a closing line with a trailing space", "```cmd\na\n``` \n\n```flow\nb\n```\n", 3, 4],
    ["a closing line with 1 backtick too many", "```cmd\na\n````\n\n```flow\nb\n```\n", 3, 5],
    ["a longer run in the middle of a line", "````cmd\na ````` b\n````\n", 2, 6],
    ["a run as long as its own inside a line", "```cmd\necho ```\n```\n", 2, 4],
  ])("refuses a fence that holds %s", (_name, text, badLine, needed) => {
    const error = contentError(() => readFence(FILE, linesOf(text), 1));
    expect(error).toMatchObject({ file: FILE, line: 1, field: "fence" });
    expect(error.detail).toBe(`this fence holds ${text.startsWith("````") ? 4 : 3} or more backticks in a row on line ${badLine}: its closing line is missing or mistyped, or it needs at least ${needed} backticks`);
  });

  it("reports an unclosed fence at its opening line", () => {
    const error = contentError(() => readFence(FILE, linesOf("a\n\n```cmd\nb\n``\n"), 3));
    expect(error).toMatchObject({ file: FILE, line: 3, field: "fence" });
    expect(error.detail).toContain("never closed");
  });

  it("reports a line that opens no fence", () => {
    expect(contentError(() => readFence(FILE, ["text"], 1))).toMatchObject({ line: 1, field: "fence" });
    expect(contentError(() => readFence(FILE, [], 4))).toMatchObject({ line: 4, field: "fence" });
  });
});
