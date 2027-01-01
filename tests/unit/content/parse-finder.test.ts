import { describe, expect, it } from "vitest";
import { parseFinder } from "@/content/parse-finder";
import { readSourceFile } from "@/content/source-file";
import { lineOf } from "@/content/source-lines";
import { contentError } from "../../fixtures/content/helpers";

const FILE = "content/pages/finder.md";
const HEADER = ["kind: page", "id: finder", "title: Find a topic"];
const ROWS = [
  "Situation: My tests need the network",
  "Hit: w1 | Fake the model | One adapter behind your own types.",
  "Hit: m3 | Fake the clock | Pass time in as a value.",
  "Situation: I lost my place",
  "Hit: setup | Daily routine | Start each day the same way.",
];
const body = (rows: readonly string[] = ROWS): string[] => ["", "Pick the line that sounds like *you*.", "", ":::finder", ...rows, ":::"];

const written = (header: readonly string[] = HEADER, lines: readonly string[] = body()): string => ["---", ...header, "---", ...lines, ""].join("\n");
const parse = (text: string, file = FILE) => parseFinder(readSourceFile(file, text));

describe("parseFinder", () => {
  it("reads finder.md to the exact typed value", () => {
    expect(parse(written())).toEqual({
      file: FILE,
      title: "Find a topic",
      intro: [{ kind: "text", text: "Pick the line that sounds like " }, { kind: "em", children: [{ kind: "text", text: "you" }] }, { kind: "text", text: "." }],
      situations: [
        {
          text: "My tests need the network",
          hits: [
            { lessonId: "w1", title: "Fake the model", blurb: "One adapter behind your own types." },
            { lessonId: "m3", title: "Fake the clock", blurb: "Pass time in as a value." },
          ],
        },
        { text: "I lost my place", hits: [{ lessonId: "setup", title: "Daily routine", blurb: "Start each day the same way." }] },
      ],
    });
  });

  it("reads a finder with no rows, and leaves the count and the lesson ids to the validator", () => {
    expect(parse(written(HEADER, body([]))).situations).toEqual([]);
    expect(parse(written(HEADER, body(["Situation: A", "Hit: gone | T | B"]))).situations[0]?.hits[0]?.lessonId).toBe("gone");
  });

  it("remembers the file line of the intro, each situation and each hit, for the validator", () => {
    const finder = parse(written());
    expect(lineOf(finder.intro)).toBe(7);
    expect(finder.situations.map((situation) => [lineOf(situation), ...situation.hits.map(lineOf)])).toEqual([[10, 11, 12], [13, 14]]);
  });

  it("reports a fence that never closes at its opening line, not as a missing finder block", () => {
    const lines = ["", "Intro.", "", '```flow title="x"', "a", "", ":::finder", ...ROWS, ":::"];
    expect(contentError(() => parse(written(HEADER, lines)))).toMatchObject({ line: 9, field: "fence" });
  });

  it("doesn't take a :::finder line inside a fence for the block", () => {
    const lines = ["", "Intro.", "", '```flow title="x"', ":::finder", "```", "", ":::finder", ...ROWS, ":::"];
    expect(contentError(() => parse(written(HEADER, lines)))).toMatchObject({ line: 13, field: "finder" });
  });

  it.each(["kind", "id", "title"])("rejects a header with no %s", (key) => {
    expect(contentError(() => parse(written(HEADER.filter((line) => !line.startsWith(`${key}: `)))))).toMatchObject({ file: FILE, line: 0, field: key });
  });

  it("rejects another kind, another id, an unknown key and another file name", () => {
    expect(contentError(() => parse(written(["kind: lesson", "id: finder", "title: T"])))).toMatchObject({ line: 2, field: "kind" });
    expect(contentError(() => parse(written(["kind: page", "id: tested", "title: T"])))).toMatchObject({ line: 3, field: "id" });
    expect(contentError(() => parse(written([...HEADER, "lede: No"])))).toMatchObject({ line: 5, field: "lede" });
    expect(contentError(() => parse(written(), "content/pages/find.md"))).toMatchObject({ file: "content/pages/find.md", line: 3, field: "id" });
  });

  it.each([
    [[], 0, "finder", "no body"],
    [["", "Only a paragraph."], 0, "finder", "no finder block"],
    [["", ":::finder", ...ROWS, ":::"], 7, "finder", "no paragraph before the block"],
    [["", "One.", "", "Two.", "", ":::finder", ...ROWS, ":::"], 11, "finder", "2 paragraphs before the block"],
    [["", "- A list.", "", ":::finder", ...ROWS, ":::"], 9, "finder", "a list where the paragraph goes"],
    [["", "A lone * star.", "", ":::finder", ...ROWS, ":::"], 7, "paragraph", "bad inline text in the paragraph"],
    [["", "Intro.", ":::finder", ...ROWS, ":::"], 8, "finder", "no blank line before the block"],
    [["", "Intro.", "", ':::finder title="x"', ...ROWS, ":::"], 9, "finder", "an attribute on the block"],
    [["", "Intro.", "", ":::finder", ...ROWS], 9, "finder", "an unclosed block"],
    [["", "Intro.", "", ":::finder", ...ROWS.slice(0, 3), "", ...ROWS.slice(3), ":::"], 13, "finder", "a blank line between rows"],
    [[...body(), "", "More text."], 17, "finder", "text after the block"],
    [body(["Hit: w1 | T | B"]), 10, "finder", "a hit before the first situation"],
    [body(["Situation: A", "Situation: B", "Hit: w1 | T | B"]), 10, "finder", "a situation with no hit"],
    [body(["Situation: A", "Hit: w1 | T | B", "Situation: B"]), 12, "finder", "a last situation with no hit"],
    [body(["Situation: ", "Hit: w1 | T | B"]), 10, "finder", "a situation with no text"],
    [body(["Situation: A", "Hit: w1 | T"]), 11, "finder", "a hit with 2 parts"],
    [body(["Situation: A", "Hit: w1 | T | B | C"]), 11, "finder", "a hit with 4 parts"],
    [body(["Situation: A", "Hit: w1 |  | B"]), 11, "finder", "a hit with an empty title"],
    [body(["Situation: A", "Hit: w1 | T | "]), 11, "finder", "a hit with an empty blurb"],
    [body(["Situation: A", "Hit: W 1 | T | B"]), 11, "finder", "a lesson id that isn't a slug"],
    [body(["Situation: A", "Hit: w1 | T | B", "Note: x"]), 12, "finder", "a row that is neither"],
  ])("rejects the body %j at line %i, field %s (%s)", (lines, line, field) => {
    expect(contentError(() => parse(written(HEADER, lines)))).toMatchObject({ file: FILE, line, field });
  });
});
