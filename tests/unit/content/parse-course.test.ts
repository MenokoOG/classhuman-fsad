import { describe, expect, it } from "vitest";
import { parseCourseFile } from "@/content/parse-course";
import { readSourceFile } from "@/content/source-file";
import { contentError } from "../../fixtures/content/helpers";

const FILE = "content/course.md";
const HEADER = [
  "kind: course", "id: fsad", "version: 1.0.0", "title: classHuman AI FSAD", "description: A course: 9 stages.",
  "stages: 9", "lessons: 65", "steps: 296", "breakSteps: 58", "criteria: 187", "reveals: 97", "files: 247", "notTested: 37",
];
const MAP = [":::map", "Row: Python core | wake-the-rookery", "Row: The relays | north-relay, east-relay", ":::"];

const written = (header: readonly string[] = HEADER, body: readonly string[] = ["", ...MAP]): string => ["---", ...header, "---", ...body, ""].join("\n");
const parse = (text: string) => parseCourseFile(readSourceFile(FILE, text));
const without = (key: string): string[] => HEADER.filter((line) => !line.startsWith(`${key}: `));
const withValue = (key: string, value: string): string[] => HEADER.map((line) => (line.startsWith(`${key}: `) ? `${key}: ${value}` : line));

describe("parseCourseFile", () => {
  it("reads course.md to the exact typed value", () => {
    expect(parse(written())).toEqual({
      file: FILE,
      id: "fsad",
      version: "1.0.0",
      title: "classHuman AI FSAD",
      description: "A course: 9 stages.",
      expected: { stages: 9, lessons: 65, steps: 296, breakSteps: 58, criteria: 187, reveals: 97, files: 247, notTested: 37 },
      mapRows: [
        { title: "Python core", stageIds: ["wake-the-rookery"] },
        { title: "The relays", stageIds: ["north-relay", "east-relay"] },
      ],
    });
  });

  it("reads a map with no rows, and leaves the count to the validator", () => {
    expect(parse(written(HEADER, ["", ":::map", ":::"])).mapRows).toEqual([]);
  });

  it.each(HEADER.map((line) => line.slice(0, line.indexOf(":"))))("rejects a header with no %s", (key) => {
    expect(contentError(() => parse(written(without(key))))).toMatchObject({ file: FILE, line: 0, field: key });
  });

  it.each([
    ["kind", "lesson", 2],
    ["id", "FSAD", 3],
    ["version", "1.0", 4],
    ["stages", "nine", 7],
    ["lessons", "0", 8],
    ["steps", "2.5", 9],
    ["breakSteps", "-1", 10],
    ["criteria", "01", 11],
    ["reveals", "9 7", 12],
    ["files", "x", 13],
    ["notTested", "many", 14],
  ])("rejects %s: %s", (key, value, line) => {
    expect(contentError(() => parse(written(withValue(key, value))))).toMatchObject({ file: FILE, line, field: key });
  });

  it("rejects an unknown key", () => {
    expect(contentError(() => parse(written([...HEADER, "pitch: No"])))).toMatchObject({ line: 15, field: "pitch" });
  });

  it.each([
    [[], 0, "no body"],
    [["", "A paragraph."], 17, "prose where the map goes"],
    [["", ":::facts", "Build :: x", ":::"], 17, "another container"],
    [["", ':::map title="x"', "Row: A | b", ":::"], 17, "an attribute on the map"],
    [["", ":::map", "Row: A | b", "", "Row: C | d", ":::"], 19, "a blank line between rows"],
    [["", ":::map", "Row: A | b"], 17, "an unclosed map"],
    [["", ":::map", "Row: A"], 17, "an unclosed map with a bad row"],
    [["", ":::map", "Row: A", ":::"], 18, "a bad row"],
    [["", ...MAP, "", "More text."], 22, "text after the map"],
    [["", ...MAP, "", ...MAP], 22, "a second map"],
  ])("rejects the body %j at line %i (%s)", (body, line) => {
    expect(contentError(() => parse(written(HEADER, body)))).toMatchObject({ file: FILE, line, field: "map" });
  });
});
