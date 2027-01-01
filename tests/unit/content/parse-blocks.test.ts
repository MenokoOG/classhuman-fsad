import { describe, expect, it } from "vitest";
import { parseBlocks } from "@/content/parse-blocks";
import type { Block, BlockContext, BlockSection } from "@/content/types";
import { contentError, FILE, linesOf } from "../../fixtures/content/helpers";

const blocks = (written: string, section: BlockSection = "teach", lessonId: string | null = "m1"): Block[] => {
  const lines = linesOf(written);
  return parseBlocks(FILE, lines, 1, lines.length, { section, lessonId });
};
const text = (value: string) => [{ kind: "text", text: value }];
const NOTE = ':::note title="T"\nText.\n:::\n';
const CMD = '```cmd lang="bash"\nls\n```\n';
const STEPS = ":::steps\nStep: A\n\nCheck: B\n\nFix: C\n:::\n";

describe("parseBlocks, one block of each kind", () => {
  it("reads a paragraph", () => {
    expect(blocks("One line with `code`.\n")).toEqual([{ kind: "paragraph", text: [{ kind: "text", text: "One line with " }, { kind: "code", text: "code" }, { kind: "text", text: "." }], line: 1 }]);
  });

  it("reads a small paragraph and a quote", () => {
    expect(blocks("Small: Bash. Node 24.\n\n> One quoted line.\n")).toEqual([
      { kind: "small", text: text("Bash. Node 24."), line: 1 },
      { kind: "quote", text: text("One quoted line."), line: 3 },
    ]);
  });

  it("reads a heading as plain text", () => {
    expect(blocks("### Read in the *docs* {x}\n")).toEqual([{ kind: "heading", text: "Read in the *docs* {x}", anchor: null, line: 1 }]);
  });

  it("reads a heading anchor on a page file only", () => {
    expect(blocks("### AWS: AIP-C01 {#exam-aws}\n", "page", null)).toEqual([{ kind: "heading", text: "AWS: AIP-C01", anchor: "exam-aws", line: 1 }]);
    expect(contentError(() => blocks("### AWS {#exam-aws}\n"))).toMatchObject({ line: 1, field: "heading" });
    expect(contentError(() => blocks("###  {#a}\n", "page", null)).detail).toBe("the heading has no text");
  });

  it("reads an unordered and an ordered list", () => {
    expect(blocks("- First\n- Second `x`\n\n1. One\n2. Two\n3. Three\n")).toEqual([
      { kind: "list", ordered: false, items: [text("First"), [{ kind: "text", text: "Second " }, { kind: "code", text: "x" }]], line: 1 },
      { kind: "list", ordered: true, items: [text("One"), text("Two"), text("Three")], line: 4 },
    ]);
  });

  it("reads a table", () => {
    expect(blocks("|  | B |\n|---|---|\n| c | d |\n")[0]).toMatchObject({ kind: "table", head: [[], text("B")], line: 1 });
  });

  it("reads both kinds of reveal", () => {
    expect(blocks("Self-check: Why?\nAnswer: Because.\n\nTry first: What?\nAnswer: `42`.\n", "steps")).toEqual([
      { kind: "reveal", variant: "self-check", question: text("Why?"), answer: text("Because."), line: 1 },
      { kind: "reveal", variant: "try-first", question: text("What?"), answer: [{ kind: "code", text: "42" }, { kind: "text", text: "." }], line: 4 },
    ]);
  });

  it("reads cmd, layout and flow fences", () => {
    expect(blocks(`${CMD}\n\`\`\`layout title="Files"\na  b\n\`\`\`\n\n\`\`\`\`flow\n\`\`\`\nx\n\`\`\`\`\n`)).toEqual([
      { kind: "command", lang: "bash", code: "ls", line: 1 },
      { kind: "diagram", variant: "layout", title: "Files", code: "a  b", line: 5 },
      { kind: "diagram", variant: "flow", title: null, code: "```\nx", line: 9 },
    ]);
  });

  it("keeps fence content that looks like grammar as code", () => {
    const code = "${x} <script></script> <!--\n:::\n---\n## Teach\n- not a list\n`tick` &lt;";
    expect(blocks(`\`\`\`cmd lang="bash"\n${code}\n\`\`\`\n`)).toEqual([{ kind: "command", lang: "bash", code, line: 1 }]);
  });

  it("reads each note variant, with and without a command", () => {
    expect(blocks(`:::note title="Pro tip"\nOne **paragraph**.\n:::\n\n:::note pause title="Stop"\nOne.\n\n${CMD}:::\n`)).toEqual([
      { kind: "note", variant: "plain", title: "Pro tip", text: [{ kind: "text", text: "One " }, { kind: "strong", children: [{ kind: "text", text: "paragraph" }] }, { kind: "text", text: "." }], command: null, line: 1 },
      { kind: "note", variant: "pause", title: "Stop", text: text("One."), command: { kind: "command", lang: "bash", code: "ls", line: 8 }, line: 5 },
    ]);
  });

  it("reads facts, docs and weights", () => {
    const read = blocks(":::facts\nNot tested :: A live call.\n:::\n\n:::docs\n- [x](https://example.com)\n:::\n\n:::weights\nA | 42 | 10%\n:::\n");
    expect(read.map((block) => [block.kind, block.line])).toEqual([["facts", 1], ["docs", 5], ["weights", 9]]);
    expect(read[0]).toMatchObject({ rows: [{ term: "Not tested", kind: "not-tested" }] });
  });

  it("reads steps and criteria with ids from the lesson", () => {
    const read = blocks(`${STEPS}\n:::criteria\n- Done.\n:::\n`, "steps", "c12");
    expect(read[0]).toMatchObject({ kind: "steps", line: 1, steps: [{ id: "c12-s1", title: "A", breakIt: false, line: 2, items: [{ kind: "check", line: 4 }], fix: text("C") }] });
    expect(read[1]).toMatchObject({ kind: "criteria", line: 9, items: [{ id: "c12-c1" }] });
  });

  it("reads every step item, a note in a step included", () => {
    const written = `:::steps\nStep: A\n\nText.\n\nSub: Label\n\nFile: f-m1-1\n\n${CMD}\nSelf-check: Q?\nAnswer: A.\n\nCheck: B\n\nAfter the check.\n\n${NOTE}\nFix: C\n\nBreak: Break it on purpose\n\nCheck: D\n\nFix: E\n:::\n`;
    const [steps] = blocks(written, "steps");
    expect(steps).toMatchObject({
      kind: "steps",
      steps: [
        { id: "m1-s1", items: [{ kind: "paragraph", line: 4 }, { kind: "sub-label", line: 6 }, { kind: "file-ref", fileId: "f-m1-1", line: 8 }, { kind: "command", line: 10 }, { kind: "reveal", line: 14 }, { kind: "check", line: 17 }, { kind: "paragraph", line: 19 }, { kind: "note", line: 21 }] },
        { id: "m1-s2", breakIt: true, title: "Break it on purpose", line: 27 },
      ],
    });
  });

  it("returns nothing for an empty range or blank lines", () => {
    expect(blocks("")).toEqual([]);
    expect(blocks("\n\n\n")).toEqual([]);
    expect(parseBlocks(FILE, ["a"], 2, 1, { section: "page", lessonId: null })).toEqual([]);
  });

  it("reads only the lines it's given", () => {
    const lines = linesOf("one\n\ntwo\n\nthree\n");
    expect(parseBlocks(FILE, lines, 3, 4, { section: "teach", lessonId: "m1" })).toEqual([{ kind: "paragraph", text: text("two"), line: 3 }]);
  });
});

describe("parseBlocks, openers and escapes", () => {
  it("reads escaped opener text as a paragraph", () => {
    const written = "\\- not a list\n\n1\\. not a list\n\n\\> not a quote\n\n\\| not a table\n\n\\### not a heading\n\n\\:::\n\nCheck\\: not a check\n\nSmall\\: not small\n\nSelf-check\\: not a reveal\n";
    const read = blocks(written);
    expect(read.every((block) => block.kind === "paragraph")).toBe(true);
    expect(read.map((block) => (block as { text: unknown }).text)).toEqual([
      text("- not a list"), text("1. not a list"), text("> not a quote"), text("| not a table"), text("### not a heading"),
      text(":::"), text("Check: not a check"), text("Small: not small"), text("Self-check: not a reveal"),
    ]);
  });

  it("reads a step line as a paragraph outside :::steps", () => {
    expect(blocks("Check: plain text here.\n\nFix: also plain.\n\nAnswer: plain too.\n", "steps").map((block) => block.kind)).toEqual(["paragraph", "paragraph", "paragraph"]);
  });

  it("reads near-openers as paragraphs", () => {
    expect(blocks("-no space\n\n2. starts at two\n\n>no space\n\n#### four hashes\n\n``x`` is code\n").map((block) => block.kind)).toEqual(["paragraph", "paragraph", "paragraph", "paragraph", "paragraph"]);
  });

  it("rejects a step line passed to a step section from outside :::steps", () => {
    expect(contentError(() => blocks("Check: B\n", "step"))).toMatchObject({ line: 1, field: "steps" });
  });
});

describe("parseBlocks errors", () => {
  it.each([
    ["One line.\nA second line.\n", 2, "paragraph", "a 2-line paragraph"],
    ["### Heading\nText.\n", 2, "heading", "text right after a heading"],
    [`${CMD}Text.\n`, 4, "command", "text right after a fence"],
    [`${NOTE}Text.\n`, 4, "note", "text right after a container"],
    ["| a |\n|---|\n| b |\nText.\n", 4, "table", "text right after a table"],
    ["Self-check: Q?\nAnswer: A.\nMore.\n", 3, "reveal", "text right after a reveal"],
    ["- One\nTwo\n", 2, "list", "a list line with no dash"],
    ["- One\n  - Nested\n", 2, "list", "a nested list"],
    ["1. One\n3. Three\n", 2, "list", "a gap in the numbers"],
    ["1. One\n1. One again\n", 2, "list", "a repeated number"],
    ["1. One\n- Two\n", 2, "list", "a dash in an ordered list"],
    ["Self-check: Q?\n", 2, "reveal", "a reveal with no answer"],
    ["Self-check: Q?\n\nAnswer: A.\n", 2, "reveal", "a blank line before the answer"],
    ["Try first: Q?\nanswer: A.\n", 2, "reveal", "a lower-case answer"],
    ["Self-check: a * b\nAnswer: A.\n", 1, "reveal", "an inline fault in the question"],
    ["Self-check: Q?\nAnswer: a ` b\n", 2, "reveal", "an inline fault in the answer"],
    ["Text.\n\n:::\n", 3, "container", "a stray closing line"],
    [":::Facts\n:::\n", 1, "container", "an upper-case container name"],
    [":::map\nRow: A | b\n:::\n", 1, "map", "a map container in a body"],
    [":::finder\n:::\n", 1, "finder", "a finder container in a body"],
    [":::aside\n:::\n", 1, "aside", "an unknown container"],
    [":::facts\nBuild :: x\n", 1, "facts", "an unclosed container"],
    ['```cmd lang="bash"\nls\n', 1, "fence", "an unclosed fence"],
    ["```cmd lang=\"bash\"\nls\n````\n", 1, "fence", "a close with more backticks"],
    ['```file id="f-m1-1" path="a.py" lang="python"\nx\n```\n', 1, "file", "a file fence outside Reference files"],
    ["```python\nx = 1\n```\n", 1, "python", "an unknown fence kind"],
    ["```flow\n```\n", 1, "flow", "an empty fence"],
    ["## Steps\n", 1, "section", "a section marker"],
    ["> a lone ] here\n", 1, "quote", "an inline fault in a quote"],
    ["Small: a lone [ here\n", 1, "small", "an inline fault in a small paragraph"],
    ["Text with a lone \\ here.\n", 1, "paragraph", "an inline fault in a paragraph"],
    ["```\nx\n```\n", 1, "paragraph", "a fence with no kind"],
  ])("rejects %j at line %i, field %s (%s)", (written, line, field) => {
    expect(contentError(() => blocks(written))).toMatchObject({ file: FILE, line, field });
  });

  it("says how to fix a 2-line paragraph", () => {
    expect(contentError(() => blocks("One.\nTwo.\n")).detail).toBe("paragraphs are one line; add a blank line");
  });

  it("rejects steps with an attribute, and steps with a fault inside", () => {
    expect(contentError(() => blocks(':::steps title="x"\n:::\n', "steps"))).toMatchObject({ line: 1, field: "steps" });
    expect(contentError(() => blocks(":::steps\nStep: A\n\nCheck: B\nFix: C\n:::\n", "steps"))).toMatchObject({ line: 5 });
    expect(contentError(() => blocks(":::steps\nStep: A\n\n### No\n\nFix: C\n:::\n", "steps"))).toMatchObject({ line: 4, field: "heading" });
    expect(contentError(() => blocks(":::steps\nStep: A\n\nCheck: B\n:::\n", "steps"))).toMatchObject({ line: 2, field: "steps" });
  });

  it("rejects a third level of containers", () => {
    const written = ':::steps\nStep: A\n\n:::note title="Outer"\nText.\n\n:::note title="Inner"\nText.\n:::\n:::\n\nFix: C\n:::\n';
    expect(contentError(() => blocks(written, "steps"))).toMatchObject({ line: 7, field: "note" });
  });

  it("rejects a note with the wrong body", () => {
    expect(contentError(() => blocks(':::note title="T"\n:::\n'))).toMatchObject({ line: 1, field: "note" });
    expect(contentError(() => blocks(`:::note title="T"\n${CMD}:::\n`))).toMatchObject({ line: 1, field: "note" });
    expect(contentError(() => blocks(':::note title="T"\nOne.\n\nTwo.\n:::\n'))).toMatchObject({ line: 1, field: "note" });
    expect(contentError(() => blocks(':::note title="T"\n- a list\n:::\n'))).toMatchObject({ line: 2, field: "list" });
  });

  it("rejects a block that runs past its range", () => {
    const lines = linesOf(":::facts\nBuild :: x\n:::\n");
    expect(contentError(() => parseBlocks(FILE, lines, 1, 2, { section: "teach", lessonId: "m1" }))).toMatchObject({ line: 1, field: "facts" });
  });

  it("rejects criteria outside a lesson", () => {
    expect(contentError(() => blocks(":::criteria\n- x\n:::\n", "steps", null))).toMatchObject({ line: 1, field: "criteria" });
  });
});

describe("parseBlocks, the context table", () => {
  const SAMPLES: Record<string, string> = {
    paragraph: "Text.\n",
    small: "Small: Text.\n",
    heading: "### Text\n",
    list: "- Text\n",
    facts: ":::facts\nBuild :: x\n:::\n",
    docs: ":::docs\n- [x](https://example.com)\n:::\n",
    table: "| a |\n|---|\n| b |\n",
    note: NOTE,
    weights: ":::weights\nA | 1 | x\n:::\n",
    quote: "> Text.\n",
    command: CMD,
    layout: '```layout title="T"\nx\n```\n',
    flow: "```flow\nx\n```\n",
    reveal: "Self-check: Q?\nAnswer: A.\n",
    steps: STEPS,
    criteria: ":::criteria\n- x\n:::\n",
  };
  const ALLOWED: Record<BlockSection, readonly string[]> = {
    teach: ["paragraph", "small", "heading", "list", "facts", "docs", "table", "note", "weights", "quote", "command", "layout", "flow", "reveal"],
    steps: ["paragraph", "small", "heading", "list", "note", "reveal", "command", "steps", "criteria"],
    step: ["paragraph", "command", "reveal", "note"],
    note: ["paragraph", "command"],
    page: ["paragraph", "small", "heading", "list", "table", "note", "quote", "flow", "facts", "docs"],
    stage: ["paragraph"],
  };
  const cases = (Object.keys(ALLOWED) as BlockSection[]).flatMap((section) => Object.keys(SAMPLES).map((kind) => [section, kind] as const));

  it.each(cases)("in a %s section, a %s block is allowed or refused by the table", (section, kind) => {
    const context: BlockContext = { section, lessonId: "m1" };
    const lines = linesOf(SAMPLES[kind] as string);
    const run = () => parseBlocks(FILE, lines, 1, lines.length, context);
    if (ALLOWED[section].includes(kind)) expect(run()).toHaveLength(1);
    else expect(contentError(run)).toMatchObject({ line: 1, field: kind, detail: `a ${kind} block isn't allowed in a ${section} section` });
  });

  it("takes exactly 1 paragraph in a stage section", () => {
    expect(blocks("\nOne paragraph.\n\n", "stage", null)).toHaveLength(1);
    expect(contentError(() => blocks("\n", "stage", null)).detail).toBe("a stage section is exactly 1 paragraph");
  });

  it("reports a second paragraph in a stage section on its own line", () => {
    const lines = linesOf("## Blurb\n\nOne.\n\n\nTwo.\n\nThree.\n");
    expect(contentError(() => parseBlocks(FILE, lines, 2, lines.length, { section: "stage", lessonId: null }))).toMatchObject({ line: 6, field: "paragraph" });
  });

  it("reports an empty stage section on its marker line, the line before the section", () => {
    const lines = linesOf("## Blurb\n\nOne.\n\n## Show your lead\n");
    expect(contentError(() => parseBlocks(FILE, lines, 6, 5, { section: "stage", lessonId: null }))).toMatchObject({ line: 5, field: "paragraph" });
    expect(contentError(() => parseBlocks(FILE, lines, 2, 1, { section: "stage", lessonId: null }))).toMatchObject({ line: 1, field: "paragraph" });
  });
});
