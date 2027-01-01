import { describe, expect, it } from "vitest";
import { parseBlocks } from "@/content/parse-blocks";
import { parseFiles } from "@/content/parse-files";
import { parseLesson } from "@/content/parse-lesson";
import { readSourceFile } from "@/content/source-file";
import type { StepsBlock } from "@/content/types";
import { contentError, readFixture } from "../../fixtures/content/helpers";

const FILE = "content/stages/07-north-relay/lessons/w1.md";
const STAGE = { id: "north-relay", repo: "rookery" } as const;
const HEADER = ["kind: lesson", "id: w1", "order: 2", "title: One adapter", "badge: W1", "short: Adapter", "tag: Part 2 · AWS", "lede: Swap models by `config` only."];
const BODY = ["", "## Teach", "", "A paragraph.", "", "## Steps", "", ":::steps", "Step: One", "", "Check: It works.", "", "Fix: Try again.", ":::"];

const written = (header: readonly string[] = HEADER, body: readonly string[] = BODY): string => ["---", ...header, "---", ...body, ""].join("\n");
const parse = (text: string) => parseLesson(readSourceFile(FILE, text), STAGE);
const without = (key: string): string[] => HEADER.filter((line) => !line.startsWith(`${key}: `));
const withValue = (key: string, value: string): string[] => HEADER.map((line) => (line.startsWith(`${key}: `) ? `${key}: ${value}` : line));

describe("parseLesson", () => {
  it("reads a small lesson to the exact typed value", () => {
    expect(parse(written())).toEqual({
      id: "w1",
      stageId: "north-relay",
      order: 2,
      title: "One adapter",
      badge: "W1",
      badgeSmall: false,
      short: "Adapter",
      navLabel: "Adapter",
      finderLabel: null,
      tag: "Part 2 · AWS",
      lede: [{ kind: "text", text: "Swap models by " }, { kind: "code", text: "config" }, { kind: "text", text: " only." }],
      teach: [{ kind: "paragraph", text: [{ kind: "text", text: "A paragraph." }], line: 14 }],
      steps: [{
        kind: "steps",
        line: 18,
        steps: [{
          id: "w1-s1", title: "One", breakIt: false, line: 19,
          items: [{ kind: "check", text: [{ kind: "text", text: "It works." }], line: 21 }],
          fix: [{ kind: "text", text: "Try again." }],
        }],
      }],
      files: [],
      file: FILE,
    });
  });

  it("reads the 3 optional keys", () => {
    const lesson = parse(written([...HEADER, "badgeSmall: true", "navLabel: AWS adapter", "finderLabel: One adapter behind your types"]));
    expect(lesson).toMatchObject({ badgeSmall: true, short: "Adapter", navLabel: "AWS adapter", finderLabel: "One adapter behind your types" });
  });

  it("reads the worked example of spec 2.11 (lesson t0) whole", () => {
    const source = readFixture("lesson-t0.md");
    const lesson = parseLesson(source, { id: "raise-the-second-nest", repo: "rookery-ts" });
    expect(lesson).toMatchObject({
      id: "t0", stageId: "raise-the-second-nest", order: 1, title: "TypeScript setup", badge: "B0", badgeSmall: false, short: "TS setup",
      navLabel: "TS setup", finderLabel: "TypeScript setup", tag: "Part 1 · Track B", file: "tests/fixtures/content/lesson-t0.md",
    });
    expect(lesson.lede).toEqual([{ kind: "text", text: "A second project: the same station as a container that works on its own and cannot reach the internet." }]);
    expect(lesson.teach).toEqual(parseBlocks(source.file, source.lines, 14, 28, { section: "teach", lessonId: "t0" }));
    expect(lesson.steps).toEqual(parseBlocks(source.file, source.lines, 30, 90, { section: "steps", lessonId: "t0" }));
    expect(lesson.files).toEqual(parseFiles(source.file, source.lines, 92, source.lines.length, { lessonId: "t0", stageRepo: "rookery-ts" }));
    expect(lesson.teach.map((block) => block.kind)).toEqual(["small", "table", "heading", "docs"]);
    expect((lesson.steps[1] as StepsBlock).steps.map((step) => step.id)).toEqual(["t0-s1", "t0-s2", "t0-s3", "t0-s4"]);
    expect(lesson.files.map((file) => [file.id, file.repo])).toEqual([["f-t0-1", "rookery-ts"], ["f-t0-2", "rookery-ts"], ["f-t0-3", "rookery-ts"], ["f-t0-4", "rookery-ts"], ["f-t0-5", "rookery-ts"]]);
  });

  it("reads every block kind, and gives a file the fence's repo over the stage's", () => {
    const lesson = parseLesson(readFixture("every-block.md"), STAGE);
    expect(lesson).toMatchObject({ id: "z9", badgeSmall: true, navLabel: "Blocks", finderLabel: null });
    expect(lesson.lede.map((node) => node.kind)).toEqual(["text", "strong", "text", "em", "text", "code", "text", "link", "text"]);
    expect(lesson.steps.map((block) => block.kind)).toEqual(["heading", "small", "list", "note", "reveal", "command", "steps", "criteria"]);
    expect(lesson.files.map((file) => file.repo)).toEqual(["rookery", "rookery", "rookery-ts"]);
  });

  it("reports a body fault with the file's own line number", () => {
    const error = contentError(() => parseLesson(readFixture("twelve-line-header.md"), STAGE));
    expect(error).toMatchObject({ file: "tests/fixtures/content/twelve-line-header.md", line: 18, field: "paragraph" });
  });

  it.each(HEADER.map((line) => line.slice(0, line.indexOf(":"))))("rejects a header with no %s", (key) => {
    expect(contentError(() => parse(written(without(key))))).toMatchObject({ file: FILE, line: 0, field: key });
  });

  it.each([
    ["kind", "page", 2],
    ["id", "W1", 3],
    ["order", "first", 4],
    ["lede", "A lone * star.", 9],
  ])("rejects %s: %s", (key, value, line) => {
    expect(contentError(() => parse(written(withValue(key, value))))).toMatchObject({ file: FILE, line, field: key });
  });

  it("rejects a flag that isn't true, and an unknown key", () => {
    expect(contentError(() => parse(written([...HEADER, "badgeSmall: yes"])))).toMatchObject({ line: 10, field: "badgeSmall" });
    expect(contentError(() => parse(written([...HEADER, "weight: 10%"])))).toMatchObject({ line: 10, field: "weight" });
  });

  it.each([
    [["", "## Teach", "", "A paragraph."], 0, "Steps", "no Steps section"],
    [BODY.slice(4), 0, "Teach", "no Teach section"],
    [[...BODY, "", "## Mission", "", "No."], 26, "section", "an unknown section"],
    [["", "## Teach", "", ":::criteria", "- One.", ":::", ...BODY.slice(4)], 14, "criteria", "criteria in the teach column"],
    [[...BODY.slice(0, 5), "## Steps", "", '```file id="f-w1-1" path="a.py" lang="python"', "x", "```"], 18, "file", "a file fence outside Reference files"],
    [[...BODY, "", "## Reference files", "", "Text."], 28, "file", "prose under Reference files"],
    [[...BODY, "", "## Reference files", "", '```file id="f-w1-1" path="a.py" lang="python" repo="rookery"', "x", "```"], 28, "file", "a file fence that repeats the stage's repo"],
  ])("rejects the body %j at line %i, field %s (%s)", (body, line, field) => {
    expect(contentError(() => parse(written(HEADER, body)))).toMatchObject({ file: FILE, line, field });
  });
});
