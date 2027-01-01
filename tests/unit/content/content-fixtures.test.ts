import { describe, expect, it } from "vitest";
import { splitSections } from "@/content/block-sections";
import { parseBlocks } from "@/content/parse-blocks";
import { expectHeaderKeys, headerFlag, headerInline, headerValue, parseContentHeader } from "@/content/parse-content-header";
import { parseFiles } from "@/content/parse-files";
import type { Block, ReferenceFile, SourceFile, StepsBlock } from "@/content/types";
import { contentError, readFixture } from "../../fixtures/content/helpers";

const REQUIRED = ["kind", "id", "order", "title", "badge", "short", "tag", "lede"];
const OPTIONAL = ["badgeSmall", "navLabel", "finderLabel"];

/** Read a lesson fixture the way the lesson parser will: header, sections, blocks, files. */
function readLesson(source: SourceFile): { teach: Block[]; steps: Block[]; files: ReferenceFile[] } {
  const header = parseContentHeader(source);
  expectHeaderKeys(header, REQUIRED, OPTIONAL);
  const lessonId = headerValue(header, "id", "slug");
  headerInline(header, "lede");
  const sections = splitSections(source.file, source.lines, header.bodyLine, ["Teach", "Steps"] as const, ["Reference files"] as const);
  const range = (name: "Teach" | "Steps" | "Reference files") => sections.get(name) ?? { from: 1, to: 0 };
  return {
    teach: parseBlocks(source.file, source.lines, range("Teach").from, range("Teach").to, { section: "teach", lessonId }),
    steps: parseBlocks(source.file, source.lines, range("Steps").from, range("Steps").to, { section: "steps", lessonId }),
    files: parseFiles(source.file, source.lines, range("Reference files").from, range("Reference files").to, { lessonId, stageRepo: "rookery" }),
  };
}

describe("the 12-line-header fixture", () => {
  const source = readFixture("twelve-line-header.md");

  it("reports a body fault with the file's own line number, not the body's", () => {
    const error = contentError(() => readLesson(source));
    expect(error).toMatchObject({ file: "tests/fixtures/content/twelve-line-header.md", line: 18, field: "paragraph" });
    expect(source.lines[17]).toBe("The fault is on line 18: a lone * star.");
    expect(error.message.startsWith("tests/fixtures/content/twelve-line-header.md:18: paragraph: ")).toBe(true);
  });

  it("gives each block its file line", () => {
    const header = parseContentHeader(source);
    expect(parseBlocks(source.file, source.lines, 15, 16, { section: "teach", lessonId: "x1" })).toMatchObject([{ kind: "paragraph", line: 16 }]);
    expect(parseBlocks(source.file, source.lines, 21, source.lines.length, { section: "steps", lessonId: "x1" })).toMatchObject([
      { kind: "steps", line: 22, steps: [{ id: "x1-s1", line: 23, items: [{ kind: "check", line: 25 }] }] },
    ]);
    expect(header.bodyLine).toBe(13);
  });
});

describe("the worked example of spec 2.11 (lesson t0)", () => {
  const source = readFixture("lesson-t0.md");
  const lesson = readLesson(source);

  it("reads the header", () => {
    const header = parseContentHeader(source);
    expect(headerValue(header, "title")).toBe("TypeScript setup");
    expect(headerValue(header, "tag")).toBe("Part 1 · Track B");
    expect(headerFlag(header, "badgeSmall")).toBe(false);
    expect(headerInline(header, "lede")).toEqual([{ kind: "text", text: "A second project: the same station as a container that works on its own and cannot reach the internet." }]);
  });

  it("reads the teach column", () => {
    expect(lesson.teach.map((block) => [block.kind, block.line])).toEqual([["small", 15], ["table", 17], ["heading", 23], ["docs", 25]]);
    expect(lesson.teach[1]).toMatchObject({ head: [[{ text: "Track A (Python)" }], [{ text: "Track B (TypeScript)" }]], rows: [{ kind: "row" }, { kind: "row" }, { kind: "row" }] });
  });

  it("reads 4 steps, each with 1 check, and no criteria", () => {
    expect(lesson.steps.map((block) => block.kind)).toEqual(["heading", "steps"]);
    const steps = (lesson.steps[1] as StepsBlock).steps;
    expect(steps.map((step) => [step.id, step.title, step.line])).toEqual([["t0-s1", "Check Node", 34], ["t0-s2", "Make the project", 44], ["t0-s3", "Install", 65], ["t0-s4", "Smoke test and commit", 76]]);
    for (const step of steps) expect(step.items.filter((item) => item.kind === "check")).toHaveLength(1);
    expect(steps[1]?.items.map((item) => item.kind)).toEqual(["command", "paragraph", "file-ref", "file-ref", "file-ref", "file-ref", "check"]);
    expect(steps[1]?.items[0]).toMatchObject({ code: "mkdir -p ~/dev/rookery-ts/{src,test,scripts} && cd ~/dev/rookery-ts\ngit init -b main" });
  });

  it("reads 5 reference files, byte for byte", () => {
    expect(lesson.files.map((file) => [file.id, file.path, file.lang, file.line])).toEqual([
      ["f-t0-1", "package.json", "json", 93], ["f-t0-2", "tsconfig.json", "json", 111], ["f-t0-3", "tsconfig.build.json", "json", 128],
      ["f-t0-4", ".gitignore", "text", 136], ["f-t0-5", "test/smoke.test.ts", "typescript", 146],
    ]);
    expect(lesson.files[3]?.code).toBe("node_modules/\ndist/\n*.db\n*.db-*\n.env\n.env.*\nresults/");
    expect(lesson.files[4]?.code).toBe("import { expect, it } from 'vitest';\n\nit('runs TypeScript', () => {\n  const answer: number = 6 * 7;\n  expect(answer).toBe(42);\n});");
  });
});

describe("the every-block fixture", () => {
  const lesson = readLesson(readFixture("every-block.md"));

  it("reads every block kind the teach column allows", () => {
    expect(lesson.teach.map((block) => block.kind)).toEqual([
      "paragraph", "small", "heading", "list", "list", "facts", "docs", "table", "note", "note", "weights", "quote",
      "command", "diagram", "diagram", "diagram", "reveal", "paragraph", "paragraph",
    ]);
  });

  it("types the facts rows, so a Not tested line can be counted", () => {
    const facts = lesson.teach.find((block) => block.kind === "facts");
    expect(facts?.rows.map((row) => row.kind)).toEqual(["build", "test", "not-tested", "other"]);
  });

  it("reads the table: empty cells, a group row, an escaped pipe and a pipe in code", () => {
    const table = lesson.teach.find((block) => block.kind === "table");
    expect(table?.head).toEqual([[], [{ kind: "text", text: "Vertex" }], [{ kind: "text", text: "Bedrock" }]]);
    expect(table?.rows).toEqual([
      { kind: "group", text: [{ kind: "text", text: "Group row text" }] },
      { kind: "row", cells: [[{ kind: "code", text: "a \\| b" }], [{ kind: "text", text: "one | two" }], []] },
    ]);
  });

  it("reads the steps column, with a block-level command and a note in a step", () => {
    expect(lesson.steps.map((block) => block.kind)).toEqual(["heading", "small", "list", "note", "reveal", "command", "steps", "criteria"]);
    const steps = lesson.steps.find((block) => block.kind === "steps")?.steps ?? [];
    expect(steps.map((step) => [step.id, step.breakIt])).toEqual([["z9-s1", false], ["z9-s2", true]]);
    expect(steps[0]?.items.map((item) => item.kind)).toEqual(["sub-label", "paragraph", "file-ref", "command", "check", "paragraph", "note", "reveal"]);
    expect(steps[0]?.items[3]).toMatchObject({ code: 'uv add "anthropic>=2.19,<3"' });
    expect(lesson.steps.find((block) => block.kind === "criteria")?.items.map((item) => item.id)).toEqual(["z9-c1", "z9-c2"]);
  });

  it("reads the reference files: a final newline, a nested fence and the other repo", () => {
    expect(lesson.files.map((file) => [file.id, file.repo, file.append, file.label])).toEqual([
      ["f-z9-1", "rookery", false, null], ["f-z9-2", "rookery", true, "README.md (add at the end)"], ["f-z9-3", "rookery-ts", false, null],
    ]);
    expect(lesson.files[0]?.code).toBe('print("</script>", "<!--", "${x}", "&lt;")\n');
    expect(lesson.files[1]?.code).toBe("```bash\necho `date`\n```");
    expect(lesson.files[2]?.code).toBe('const dash = "a \u2013 b";');
  });
});
