import { describe, expect, it } from "vitest";
import { commandBlock, diagramBlock, expectInfoKeys, parseFence, parseFenceInfo } from "@/content/parse-fence-info";
import { contentError, FILE, linesOf } from "../../fixtures/content/helpers";

const info = (text: string) => parseFenceInfo(FILE, 9, text);

describe("parseFenceInfo", () => {
  it("reads a kind alone", () => {
    const read = info("flow");
    expect(read.kind).toBe("flow");
    expect(read.attrs.size).toBe(0);
    expect(read.flags.size).toBe(0);
  });

  it("reads attributes and flags in any order", () => {
    const read = info('file id="f-w0-1" append path="pyproject.toml" label="pyproject.toml (add at the end)" nonascii');
    expect(read.kind).toBe("file");
    expect([...read.attrs]).toEqual([["id", "f-w0-1"], ["path", "pyproject.toml"], ["label", "pyproject.toml (add at the end)"]]);
    expect([...read.flags]).toEqual(["append", "nonascii"]);
  });

  it("lets a value hold anything but a double quote", () => {
    expect(info("note title=\"It's <b> = `x` \\ ok\"").attrs.get("title")).toBe("It's <b> = `x` \\ ok");
    expect(info('note title=""').attrs.get("title")).toBe("");
  });

  it.each([
    ["", "no kind"],
    ["Cmd", "an upper-case kind"],
    ['cmd  lang="bash"', "2 spaces"],
    ['cmd lang="bash" ', "a trailing space"],
    ["cmd lang=bash", "no quotes"],
    ['cmd lang="bash', "an unclosed value"],
    ['cmd lang="bash"x', "text right after a value"],
    ['cmd Lang="bash"', "an upper-case name"],
    ['cmd lang="a"b"', "a quote inside a value"],
    ["cmd non-ascii", "a flag with a hyphen"],
  ])("rejects %j (%s)", (text) => {
    expect(contentError(() => info(text))).toMatchObject({ file: FILE, line: 9 });
  });

  it("rejects a name written twice", () => {
    expect(contentError(() => info('cmd lang="bash" lang="python"')).detail).toContain('"lang" is written twice');
    expect(contentError(() => info("cmd nonascii nonascii")).field).toBe("cmd");
    expect(contentError(() => info('cmd lang="x" lang')).detail).toContain("twice");
  });
});

describe("expectInfoKeys", () => {
  it("passes when the rule is met", () => {
    expect(() => expectInfoKeys(FILE, 1, info('cmd lang="bash" nonascii'), { required: ["lang"], flags: ["nonascii"] })).not.toThrow();
  });

  it("names a missing attribute, an unknown attribute and an unknown flag", () => {
    expect(contentError(() => expectInfoKeys(FILE, 3, info("cmd"), { required: ["lang"] })).detail).toBe('the "lang" attribute is missing');
    expect(contentError(() => expectInfoKeys(FILE, 3, info('cmd lang="bash" title="x"'), { required: ["lang"] })).detail).toBe('unknown attribute "title"');
    expect(contentError(() => expectInfoKeys(FILE, 3, info("facts wide"), {}))).toMatchObject({ line: 3, field: "facts", detail: 'unknown flag "wide"' });
  });
});

describe("parseFence", () => {
  const fence = (text: string, at = 1) => parseFence(FILE, linesOf(text), at);

  it("reads a fence of any length of 3 or more", () => {
    expect(fence('```cmd lang="bash"\nls\n```\n')).toMatchObject({ kind: "cmd", line: 1, end: 3, code: "ls" });
    expect(fence("`````flow\n```\n`````\n")).toMatchObject({ kind: "flow", end: 3, code: "```" });
  });

  it("rejects empty content", () => {
    expect(contentError(() => fence("```flow\n```\n"))).toMatchObject({ line: 1, field: "flow", detail: "a fence can't be empty" });
    expect(contentError(() => fence("\n```flow\n\n```\n", 2))).toMatchObject({ line: 2, field: "flow" });
  });

  it.each([["no-break space", "a\u00a0b"], ["thin space", "a\u2009b"], ["look-alike hyphen", "a\u2010b"], ["arrow", "a \u2192 b"], ["letter", "ma\u00f1ana"], ["tab", "a\tb"]])(
    "needs the nonascii flag for a %s, and keeps the bytes",
    (_name, code) => {
      expect(fence(`\`\`\`flow nonascii\n${code}\n\`\`\`\n`).code).toBe(code);
      expect(contentError(() => fence(`\`\`\`flow\n${code}\n\`\`\`\n`)).detail).toContain("add the nonascii flag");
    },
  );

  it("forbids the nonascii flag on printable ASCII", () => {
    expect(contentError(() => fence("```flow nonascii\n~ plain !\n\n```\n"))).toMatchObject({ line: 1, field: "flow", detail: "the code is all printable ASCII (U+0020 to U+007E); remove the nonascii flag" });
  });

  it.each([["a tab", "a\tb"], ["U+007F", "a\u007fb"], ["a letter past ASCII", "ma\u00f1ana"]])("says what the nonascii flag is about when the code holds %s", (_name, code) => {
    expect(contentError(() => fence(`\`\`\`flow\n${code}\n\`\`\`\n`)).detail).toBe("the code holds a character outside printable ASCII (U+0020 to U+007E; a tab counts); add the nonascii flag");
  });

  it("refuses a fence that holds a backtick run as long as its own", () => {
    expect(contentError(() => fence('```cmd lang="bash"\nls\n\nText.\n\n```flow\na\n```\n'))).toMatchObject({ line: 1, field: "fence" });
  });

  it("reports an unclosed fence at its opening line", () => {
    expect(contentError(() => fence("text\n```flow\na\n", 2))).toMatchObject({ line: 2, field: "fence" });
  });
});

describe("commandBlock and diagramBlock", () => {
  const fence = (text: string) => parseFence(FILE, linesOf(text), 1);

  it("builds a command for bash and python", () => {
    expect(commandBlock(FILE, fence('```cmd lang="bash"\nls\n```\n'))).toEqual({ kind: "command", lang: "bash", code: "ls", line: 1 });
    expect(commandBlock(FILE, fence('```cmd lang="python"\nprint(1)\n```\n')).lang).toBe("python");
  });

  it("rejects a command with no lang, another lang or another attribute", () => {
    expect(contentError(() => commandBlock(FILE, fence("```cmd\nls\n```\n"))).detail).toContain('"lang" attribute is missing');
    expect(contentError(() => commandBlock(FILE, fence('```cmd lang="sh"\nls\n```\n')))).toMatchObject({ line: 1, field: "cmd" });
    expect(contentError(() => commandBlock(FILE, fence('```cmd lang="bash" title="x"\nls\n```\n'))).detail).toContain("unknown attribute");
    expect(contentError(() => commandBlock(FILE, fence('```cmd lang="bash" append\nls\n```\n'))).detail).toContain("unknown flag");
  });

  it("builds a layout with its title, and a flow with or without one", () => {
    expect(diagramBlock(FILE, fence('```layout title="Files"\na b\n```\n'), "layout")).toEqual({ kind: "diagram", variant: "layout", title: "Files", code: "a b", line: 1 });
    expect(diagramBlock(FILE, fence("```flow\na\n```\n"), "flow").title).toBeNull();
    expect(diagramBlock(FILE, fence('```flow title="T"\na\n```\n'), "flow").title).toBe("T");
  });

  it("rejects a layout with no title and a flow with a lang", () => {
    expect(contentError(() => diagramBlock(FILE, fence("```layout\na\n```\n"), "layout")).detail).toContain('"title" attribute is missing');
    expect(contentError(() => diagramBlock(FILE, fence('```flow lang="bash"\na\n```\n'), "flow")).detail).toContain("unknown attribute");
  });
});
