import { describe, expect, it } from "vitest";
import { isPageId, parseInline, parseLinkTarget } from "@/content/parse-inline";
import type { InlineText } from "@/content/types";
import { contentError, FILE } from "../../fixtures/content/helpers";

const inline = (text: string): InlineText => parseInline(FILE, 12, "lede", text);
const text = (value: string) => ({ kind: "text", text: value });
const code = (value: string) => ({ kind: "code", text: value });

describe("parseInline constructs", () => {
  it("reads plain text as 1 node, untrimmed", () => {
    expect(inline("A person asks and waits")).toEqual([text("A person asks and waits")]);
    expect(inline(" two  spaces ")).toEqual([text(" two  spaces ")]);
  });

  it("keeps _ and raw HTML as plain text", () => {
    expect(inline("snake_case and __init__ and <b>x</b> & 1 < 2 > 0")).toEqual([text("snake_case and __init__ and <b>x</b> & 1 < 2 > 0")]);
  });

  it("reads a code span as is: no trimming, no escapes", () => {
    expect(inline("`v24`")).toEqual([code("v24")]);
    expect(inline("a ` x \\* [y] ` b")).toEqual([text("a "), code(" x \\* [y] "), text(" b")]);
  });

  it("reads a double-backtick span that holds single backticks", () => {
    expect(inline("``echo `date` now``")).toEqual([code("echo `date` now")]);
    expect(inline("```a``")).toEqual([code("`a")]);
  });

  it("reads strong and em", () => {
    expect(inline("**bold** and *soft*")).toEqual([
      { kind: "strong", children: [text("bold")] }, text(" and "), { kind: "em", children: [text("soft")] },
    ]);
  });

  it("lets strong, em and link text hold text, escapes and code", () => {
    expect(inline("**run `ls` \\*now\\***")).toEqual([{ kind: "strong", children: [text("run "), code("ls"), text(" *now*")] }]);
    expect(inline("*a `b`*")).toEqual([{ kind: "em", children: [text("a "), code("b")] }]);
    expect(inline("[`node:sqlite` docs\\]](https://nodejs.org/api/sqlite.html)")).toEqual([
      { kind: "link", target: { kind: "https", url: "https://nodejs.org/api/sqlite.html" }, children: [code("node:sqlite"), text(" docs]")] },
    ]);
  });

  it("reads 2 emphasis runs that touch", () => {
    expect(inline("*a**b*")).toEqual([{ kind: "em", children: [text("a")] }, { kind: "em", children: [text("b")] }]);
  });

  it("reads each link target form", () => {
    const target = (written: string) => (inline(`[x](${written})`)[0] as { target: unknown }).target;
    expect(target("https://a.example/b_c-d.~e/?q=1&r=%20+s:t@u,v;w!#frag")).toEqual({ kind: "https", url: "https://a.example/b_c-d.~e/?q=1&r=%20+s:t@u,v;w!#frag" });
    expect(target("lesson:m1")).toEqual({ kind: "lesson", lessonId: "m1" });
    expect(target("file:f-w0-1")).toEqual({ kind: "file", fileId: "f-w0-1" });
    expect(target("page:exam-maps")).toEqual({ kind: "page", pageId: "exam-maps", anchor: null });
    expect(target("page:exam-maps#exam-aws")).toEqual({ kind: "page", pageId: "exam-maps", anchor: "exam-aws" });
    expect(target("page:home#path")).toEqual({ kind: "page", pageId: "home", anchor: "path" });
  });
});

describe("parseInline escapes", () => {
  it.each([..."!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~"])("reads \\%s as the mark itself", (mark) => {
    expect(inline(`a\\${mark}b`)).toEqual([text(`a${mark}b`)]);
  });

  it("joins escapes into the text around them", () => {
    expect(inline("\\*not em\\* and \\[not a link\\] and \\`not code\\` and a \\\\")).toEqual([text("*not em* and [not a link] and `not code` and a \\")]);
  });

  it("reads an escaped opener as a paragraph's first text", () => {
    expect(inline("\\- not a list")).toEqual([text("- not a list")]);
    expect(inline("1\\. not a list")).toEqual([text("1. not a list")]);
    expect(inline("Check\\: not a check")).toEqual([text("Check: not a check")]);
    expect(inline("\\### not a heading")).toEqual([text("### not a heading")]);
    expect(inline("\\:::")).toEqual([text(":::")]);
  });
});

describe("parseInline errors", () => {
  it("carries the file, line and field it was given", () => {
    const error = contentError(() => inline("a * b"));
    expect(error).toMatchObject({ file: FILE, line: 12, field: "lede" });
    expect(error.message.startsWith(`${FILE}:12: lede: `)).toBe(true);
  });

  it.each([
    ["", "empty text"],
    ["a * b", "a lone *"],
    ["a ** b", "a lone **"],
    ["a ` b", "a lone backtick"],
    ["a `` b", "a lone double backtick"],
    ["a `b`` c", "a backtick left over"],
    ["a [ b", "a lone ["],
    ["a ] b", "a lone ]"],
    ["a \\ b", "a backslash before a space"],
    ["a \\n", "a backslash before a letter"],
    ["end \\", "a backslash at the end"],
    ["````", "empty code"],
    ["****", "empty strong"],
    ["[](lesson:m1)", "empty link text"],
    ["**a*b**", "em inside strong"],
    ["***a***", "strong and em together"],
    ["*a [b](lesson:m1)*", "a link inside em"],
    ["**a [b](lesson:m1)**", "a link inside strong"],
    ["[**a**](lesson:m1)", "strong inside a link"],
    ["[*a*](lesson:m1)", "em inside a link"],
    ["[a [b](lesson:m1)](lesson:m2)", "a link inside a link"],
    ["[a] (lesson:m1)", "a space before the target"],
    ["[a](lesson:m1", "an unclosed target"],
    ["[a]", "a link with no target"],
  ])("rejects %j (%s)", (written) => {
    expect(contentError(() => inline(written)).line).toBe(12);
  });

  it.each([
    "http://example.com", "mailto:a@example.com", "javascript:alert(1)", "../m1/", "#anchor", "", "https://",
    "https://a b", "https://a\"b", "https://a'b", "https://a[b", "https://a<b", "HTTPS://a.example",
    "lesson:", "lesson:M1", "lesson:m1#x", "lesson:m_1", "file:w0-1", "file:f-w0", "file:f-w0-0", "file:f-w0-x",
    "page:nowhere", "page:home#", "page:home#Path", "page:", "page:exam-maps#a#b",
  ])("rejects the link target %j", (target) => {
    expect(contentError(() => inline(`[x](${target})`)).detail).toContain("link");
  });

  it("rejects a target with a parenthesis, because the target ends at the first )", () => {
    expect(contentError(() => inline("[x](https://a.example/(b))"))).toMatchObject({ line: 12 });
  });
});

describe("parseLinkTarget and isPageId", () => {
  it("returns null for a target with none of the 4 forms", () => {
    expect(parseLinkTarget("ftp://x")).toBeNull();
    expect(parseLinkTarget("lesson:m1")).toEqual({ kind: "lesson", lessonId: "m1" });
  });

  it("knows the 7 page ids", () => {
    for (const id of ["home", "laws", "setup", "exam-maps", "finder", "tested", "about"]) expect(isPageId(id)).toBe(true);
    expect(isPageId("progress")).toBe(false);
  });
});
