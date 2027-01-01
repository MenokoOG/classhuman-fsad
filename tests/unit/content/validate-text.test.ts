import { describe, expect, it } from "vitest";
import { readSourceFile } from "@/content/source-file";
import { validateText } from "@/content/validate-text";
import { smallSources } from "../../fixtures/course/small-course";

const FILE = "content/pages/about.md";
const check = (text: string) => validateText([readSourceFile(FILE, text)]).map((error) => error.message);
const page = (...body: string[]): string => ["---", "kind: page", "id: about", "title: About", "---", "", ...body, ""].join("\n");

describe("validateText", () => {
  it("passes the small course", () => {
    expect(validateText(smallSources())).toEqual([]);
  });

  it.each([
    ["a no-break space", "\u00A0", "U+00A0"],
    ["a zero-width space", "\u200B", "U+200B"],
    ["a thin space", "\u2009", "U+2009"],
    ["a control character", "\u0007", "U+0007"],
    ["a line separator", "\u2028", "U+2028"],
    ["a private-use character", "\uE000", "U+E000"],
    ["a format character past the BMP", "\u{E0001}", "U+E0001"],
    ["an unassigned code point", "\u0378", "U+0378"],
    ["a paragraph separator", "\u2029", "U+2029"],
    ["a lone surrogate", "\uD800", "U+D800"],
  ])("V26: reports %s in prose", (_name, char, label) => {
    expect(check(page(`One${char}two.`))).toEqual([`${FILE}:7: V26: hidden character ${label} at column 4; remove it or write it in a fence with the nonascii flag`]);
  });

  it("V26: reports a hidden character in a header value and in inline code", () => {
    expect(check(page("Use `a\u00A0b`.").replace("title: About", "title: Ab\u200Bout"))).toEqual([
      `${FILE}:4: V26: hidden character U+200B at column 10; remove it or write it in a fence with the nonascii flag`,
      `${FILE}:7: V26: hidden character U+00A0 at column 7; remove it or write it in a fence with the nonascii flag`,
    ]);
  });

  it("V26 and V27: leave fence content alone", () => {
    expect(check(page("```flow nonascii", "a\u00A0b\tc ", "```"))).toEqual([]);
  });

  it.each([
    ["a no-break space in a title", '```flow title="a\u00A0b"', "V26: hidden character U+00A0 at column 17; remove it or write it in a fence with the nonascii flag"],
    ["a zero-width space in a path", '```file id="f-a-1" path="src/a\u200B.py" lang="python"', "V26: hidden character U+200B at column 31; remove it or write it in a fence with the nonascii flag"],
    ["a right-to-left override in a label", '```file id="f-a-1" path="a.py" lang="python" label="x\u202Ey"', "V26: hidden character U+202E at column 54; remove it or write it in a fence with the nonascii flag"],
    ["a tab in a title", '```flow title="a\tb"', "V27: a tab at column 17; use spaces"],
    ["a trailing space", '```flow title="a" ', "V27: trailing space; remove it"],
  ])("V26 and V27: check a fence's opening line, because its values are prose: %s", (_name, open, fault) => {
    expect(check(page(open, "a\u00A0b\tc ", "```"))).toEqual([`${FILE}:7: ${fault}`]);
  });

  it("V26 and V27: check the opening line of every fence, and of a fence that never closes", () => {
    const where = (text: string) => validateText([readSourceFile(FILE, text)]).map((error) => `${error.line} ${error.field}`);
    expect(where(page('```flow title="a\u00A0b"', "x", "```", '```flow title="c\u00A0d" nonascii', "y\u00A0 ", "```"))).toEqual(["7 V26", "10 V26"]);
    expect(where(page('```flow title="a\u00A0b"', "x\t"))).toEqual(["7 V26"]);
  });

  it("V26: allows the visible non-ASCII characters the course uses", () => {
    expect(check(page("Part 1 · Track B ★ ñ ú non\u2011breaking"))).toEqual([]);
  });

  it("V27: reports a tab", () => {
    expect(check(page("One\ttwo."))).toEqual([`${FILE}:7: V27: a tab at column 4; use spaces`]);
  });

  it("V27: reports a trailing space", () => {
    expect(check(page("One two. "))).toEqual([`${FILE}:7: V27: trailing space; remove it`]);
  });

  it("V27: reports a CR on each line that has one", () => {
    const errors = check(page("One.").replaceAll("\n", "\r\n"));
    expect(errors).toHaveLength(7);
    expect(errors[0]).toBe(`${FILE}:1: V27: a CR line end; save the file with LF line ends`);
  });

  it("V27: reports a byte order mark", () => {
    expect(check(`\uFEFF${page("One.")}`)).toEqual([`${FILE}:1: V27: the file starts with a byte order mark; remove it`]);
  });

  it("V27: reports a missing final newline", () => {
    expect(check(page("One.").slice(0, -1))).toEqual([`${FILE}:7: V27: the file must end with exactly 1 newline; it has none`]);
  });

  it("V27: reports more than 1 final newline", () => {
    expect(check(`${page("One.")}\n\n`)).toEqual([`${FILE}:9: V27: the file must end with exactly 1 newline; it has more`]);
  });

  it("V27: reports an empty file as a whole-file fault", () => {
    expect(check("")).toEqual([`${FILE}: V27: the file is empty`]);
  });

  it("reports every fault of every file, in file then line order", () => {
    const errors = validateText([readSourceFile("content/b.md", page("One. ")), readSourceFile("content/a.md", page("Tab\t.", "", "Nb\u00A0sp."))]);
    expect(errors.map((error) => `${error.file}:${error.line} ${error.field}`)).toEqual(["content/a.md:7 V27", "content/a.md:9 V26", "content/b.md:7 V27"]);
  });
});
