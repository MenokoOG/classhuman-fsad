import { describe, expect, it } from "vitest";
import {
  expectHeaderKeys, headerFlag, headerInline, headerInt, headerOptional, headerValue, parseContentHeader,
} from "@/content/parse-content-header";
import { readSourceFile } from "@/content/source-file";
import { contentError, FILE, readFixture } from "../../fixtures/content/helpers";

const header = (text: string) => parseContentHeader(readSourceFile(FILE, text));
const GOOD = "---\nkind: lesson\nid: m1\norder: 3\nversion: 1.0.0\nbadgeSmall: true\nlede: A **bold** start: with a colon.\n---\n\n## Teach\n";

describe("parseContentHeader", () => {
  it("returns each key with its value and file line, and the line the body starts on", () => {
    const read = header(GOOD);
    expect(read.file).toBe(FILE);
    expect([...read.fields]).toEqual([
      ["kind", { value: "lesson", line: 2 }],
      ["id", { value: "m1", line: 3 }],
      ["order", { value: "3", line: 4 }],
      ["version", { value: "1.0.0", line: 5 }],
      ["badgeSmall", { value: "true", line: 6 }],
      ["lede", { value: "A **bold** start: with a colon.", line: 7 }],
    ]);
    expect(read.bodyLine).toBe(9);
  });

  it("uses the value as is, with no trimming", () => {
    expect(header("---\ntitle:  two spaces in front\n---\n").fields.get("title")?.value).toBe(" two spaces in front");
  });

  it("reads a file with an empty body", () => {
    const read = header("---\nkind: page\n---\n");
    expect(read.bodyLine).toBe(4);
  });

  it("counts 12 header lines in the fixture, so the body starts on line 13", () => {
    const read = parseContentHeader(readFixture("twelve-line-header.md"));
    expect(read.bodyLine).toBe(13);
    expect(read.fields.get("navLabel")).toEqual({ value: "Twelve lines", line: 11 });
  });

  it.each([
    ["kind: page\n---\n", 1, "header", "no opening line"],
    ["\n---\nkind: page\n---\n", 1, "header", "a blank first line"],
    ["---\nkind: page\n", 1, "header", "no closing line"],
    ["---\nkind: page\n\nid: home\n---\n", 3, "header", "a blank line in the header"],
    ["---\nkind:page\n---\n", 2, "header", "no space after the colon"],
    ["---\nkind: page\n1d: x\n---\n", 3, "header", "a key that starts with a digit"],
    ["---\nkind: page\nmy-key: x\n---\n", 3, "header", "a key with a hyphen"],
    ["---\nkind: page\n  id: x\n---\n", 3, "header", "an indented key"],
    ["---\nkind: page\nid: a\nid: b\n---\n", 4, "id", "a repeated key"],
    ["---\nkind: page\ntitle: \n---\n", 3, "title", "an empty value"],
  ])("rejects %j at line %i (%s: %s)", (text, line, field) => {
    expect(contentError(() => header(text))).toMatchObject({ file: FILE, line, field });
  });
});

describe("expectHeaderKeys", () => {
  it("passes when every key is known and every required key is there", () => {
    expect(() => expectHeaderKeys(header(GOOD), ["kind", "id", "order", "version", "lede"], ["badgeSmall", "navLabel"])).not.toThrow();
  });

  it("reports an unknown key at its own line", () => {
    expect(contentError(() => expectHeaderKeys(header(GOOD), ["kind", "id", "order", "version", "lede"]))).toMatchObject({ line: 6, field: "badgeSmall", detail: "unknown key" });
  });

  it("reports a missing required key against the file", () => {
    const error = contentError(() => expectHeaderKeys(header("---\nkind: page\n---\n"), ["kind", "title"]));
    expect(error).toMatchObject({ line: 0, field: "title" });
    expect(error.message).toBe(`${FILE}: title: this required key is missing`);
  });
});

describe("header value readers", () => {
  const read = header(GOOD);

  it("reads text, slug, int and semver values", () => {
    expect(headerValue(read, "lede")).toBe("A **bold** start: with a colon.");
    expect(headerValue(read, "id", "slug")).toBe("m1");
    expect(headerValue(read, "version", "semver")).toBe("1.0.0");
    expect(headerInt(read, "order")).toBe(3);
  });

  it.each([
    ["slug", "Wake-Up"], ["slug", "a--b"], ["slug", "-a"], ["slug", "a_b"],
    ["int", "0"], ["int", "03"], ["int", "-1"], ["int", "1.5"], ["int", "one"],
    ["semver", "1.0"], ["semver", "v1.0.0"], ["semver", "1.0.0-rc1"],
  ] as const)("rejects the %s value %j at its line", (type, value) => {
    const bad = header(`---\nkind: page\nkey: ${value}\n---\n`);
    expect(contentError(() => headerValue(bad, "key", type))).toMatchObject({ line: 3, field: "key" });
  });

  it("reports a missing required value", () => {
    expect(contentError(() => headerValue(read, "title"))).toMatchObject({ line: 0, field: "title" });
    expect(contentError(() => headerInt(read, "steps"))).toMatchObject({ line: 0, field: "steps" });
  });

  it("reads an optional value, or null", () => {
    expect(headerOptional(read, "id")).toBe("m1");
    expect(headerOptional(read, "navLabel")).toBeNull();
  });

  it("reads a flag: there and true, or left out", () => {
    expect(headerFlag(read, "badgeSmall")).toBe(true);
    expect(headerFlag(read, "other")).toBe(false);
    expect(contentError(() => headerFlag(header("---\nbadgeSmall: false\n---\n"), "badgeSmall"))).toMatchObject({ line: 2, field: "badgeSmall" });
    expect(contentError(() => headerFlag(header("---\nbadgeSmall: yes\n---\n"), "badgeSmall")).line).toBe(2);
  });

  it("parses an inline value, with errors on the key's own line", () => {
    expect(headerInline(read, "lede")).toEqual([
      { kind: "text", text: "A " }, { kind: "strong", children: [{ kind: "text", text: "bold" }] }, { kind: "text", text: " start: with a colon." },
    ]);
    const bad = header("---\nkind: page\nid: home\nlede: a lone * star\n---\n");
    expect(contentError(() => headerInline(bad, "lede"))).toMatchObject({ file: FILE, line: 4, field: "lede" });
    expect(contentError(() => headerInline(bad, "pathIntro"))).toMatchObject({ line: 0, field: "pathIntro" });
  });
});
