import { describe, expect, it } from "vitest";
import { fenceLineSet, matchFenceOpen, readFence, readSourceFile } from "@/content/source-file";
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
    const source = readSourceFile(FILE, "````file id=\"f-a-1\"\n```bash\nx\n```\n`````\n````\nafter\n");
    expect([...source.fenceLines]).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("treats an unclosed fence as running to the end of the file", () => {
    expect([...readSourceFile(FILE, "a\n```cmd\nb\nc\n").fenceLines]).toEqual([2, 3, 4]);
  });

  it("finds 2 fences and the text between them", () => {
    expect([...fenceLineSet(linesOf("```cmd\na\n```\n\ntext\n\n```flow\nb\n```\n"))]).toEqual([1, 2, 3, 7, 8, 9]);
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

  it("keeps a shorter or longer backtick run as content", () => {
    expect(readFence(FILE, linesOf("````cmd\n```\n`````\n````\n"), 1).code).toBe("```\n`````");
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
