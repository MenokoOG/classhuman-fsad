import { describe, expect, it } from "vitest";
import { isAllowedIn, splitSections } from "@/content/block-sections";
import type { PlacedKind } from "@/content/block-sections";
import type { BlockSection } from "@/content/types";
import { contentError, FILE, linesOf, readFixture } from "../../fixtures/content/helpers";

const LESSON = ["Teach", "Steps"] as const;
const FILES = ["Reference files"] as const;
const split = (text: string, from = 1) => splitSections(FILE, linesOf(text), from, LESSON, FILES);

describe("splitSections", () => {
  it("returns the lines between each marker and the next", () => {
    const sections = split("---\nid: a\n---\n\n## Teach\n\nText.\n\n## Steps\n\nMore.\n\n## Reference files\n\nLast.\n", 4);
    expect([...sections]).toEqual([["Teach", { from: 6, to: 8 }], ["Steps", { from: 10, to: 12 }], ["Reference files", { from: 14, to: 15 }]]);
  });

  it("leaves an optional section out when it isn't written", () => {
    const sections = split("## Teach\nA.\n## Steps\n");
    expect([...sections.keys()]).toEqual(["Teach", "Steps"]);
    expect(sections.get("Teach")).toEqual({ from: 2, to: 2 });
    expect(sections.get("Steps")).toEqual({ from: 4, to: 3 });
  });

  it("reads a ## line inside a fence as code", () => {
    const sections = split('## Teach\n\n```cmd lang="bash"\n## Steps\n## Nope\n```\n\n## Steps\n');
    expect(sections.get("Teach")).toEqual({ from: 2, to: 7 });
  });

  it("reports a broken fence at its opening line, before it looks for a section the fence hid", () => {
    const missing = contentError(() => split('## Teach\n\n```cmd lang="bash"\nls\n\nText.\n\n## Steps\n\n```cmd lang="bash"\npwd\n```\n'));
    expect(missing).toMatchObject({ file: FILE, line: 3, field: "fence" });
    expect(missing.detail).toContain("on line 10");
    expect(contentError(() => split("## Teach\n\n```flow\na\n\n## Steps\n"))).toMatchObject({ line: 3, field: "fence" });
  });

  it("splits the 12-line-header fixture in file lines", () => {
    const source = readFixture("twelve-line-header.md");
    expect([...splitSections(source.file, source.lines, 13, LESSON, FILES)]).toEqual([["Teach", { from: 15, to: 19 }], ["Steps", { from: 21, to: 28 }]]);
  });

  it("splits the 3 stage sections", () => {
    const names = ["Blurb", "After this you can", "Show your lead"] as const;
    const sections = splitSections(FILE, linesOf("## Blurb\n\nA.\n\n## After this you can\n\nB.\n\n## Show your lead\n\nC.\n"), 1, names);
    expect(sections.get("After this you can")).toEqual({ from: 6, to: 8 });
  });

  it.each([
    ["Intro.\n\n## Teach\n\n## Steps\n", 1, "section", "text before the first section"],
    ["## Teach\n\n## Notes\n\n## Steps\n", 3, "section", "an unknown section"],
    ["## Teach\n\n## teach\n", 3, "section", "a section in the wrong case"],
    ["## Teach\n\n## Teach\n\n## Steps\n", 3, "Teach", "a section written twice"],
    ["## Steps\n\n## Teach\n", 3, "Teach", "sections out of order"],
    ["## Teach\n\n## Reference files\n\n## Steps\n", 5, "Steps", "the optional section too early"],
    ["## Teach\n\nText.\n", 0, "Steps", "a missing section"],
    ["", 0, "Teach", "an empty body"],
  ])("rejects %j at line %i, field %s (%s)", (text, line, field) => {
    expect(contentError(() => split(text))).toMatchObject({ file: FILE, line, field });
  });

  it("accepts a body with no section when none is required", () => {
    expect(splitSections(FILE, linesOf("\n\n"), 1, [], FILES).size).toBe(0);
    expect(contentError(() => splitSections(FILE, ["text"], 1, [], []))).toMatchObject({ line: 1, field: "section" });
  });
});

describe("isAllowedIn", () => {
  const ALL: readonly PlacedKind[] = ["paragraph", "small", "heading", "list", "docs", "table", "note", "facts", "reveal", "command", "layout", "flow", "criteria", "weights", "quote", "steps"];
  const TABLE: Record<BlockSection, readonly PlacedKind[]> = {
    teach: ["paragraph", "small", "heading", "list", "facts", "docs", "table", "note", "weights", "quote", "command", "layout", "flow", "reveal"],
    steps: ["paragraph", "small", "heading", "list", "note", "reveal", "command", "steps", "criteria"],
    step: ["paragraph", "command", "reveal", "note"],
    note: ["paragraph", "command"],
    page: ["paragraph", "small", "heading", "list", "table", "note", "quote", "flow", "facts", "docs"],
    stage: ["paragraph"],
  };

  it.each(Object.keys(TABLE) as BlockSection[])("matches the context table for a %s section", (section) => {
    for (const kind of ALL) expect(isAllowedIn(section, kind), `${kind} in ${section}`).toBe(TABLE[section].includes(kind));
  });
});
