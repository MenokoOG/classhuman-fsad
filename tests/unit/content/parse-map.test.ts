import { describe, expect, it } from "vitest";
import { parseMap } from "@/content/parse-map";
import { lineOf } from "@/content/source-lines";
import { contentError, FILE } from "../../fixtures/content/helpers";

const rows = (...texts: string[]) => texts.map((text, index) => ({ line: index + 20, text }));

describe("parseMap", () => {
  it("reads a row with 1 stage and a row with 2", () => {
    expect(parseMap(FILE, rows("Row: Python core | wake-the-rookery", "Row: The 3 relays | north-relay, east-relay"))).toEqual([
      { title: "Python core", stageIds: ["wake-the-rookery"] },
      { title: "The 3 relays", stageIds: ["north-relay", "east-relay"] },
    ]);
  });

  it("remembers each row's file line, for the validator", () => {
    expect(parseMap(FILE, rows("Row: A | one", "Row: B | two, three")).map(lineOf)).toEqual([20, 21]);
  });

  it("returns nothing for no rows, and leaves the row count and the stage list to the validator", () => {
    expect(parseMap(FILE, [])).toEqual([]);
    expect(parseMap(FILE, rows("Row: A | x, x"))).toEqual([{ title: "A", stageIds: ["x", "x"] }]);
  });

  it.each([
    ["Python core | wake-the-rookery", "no Row: prefix"],
    ["Row: Python core", "no stage ids"],
    ["Row:  | wake-the-rookery", "an empty title"],
    ["Row: Python core | ", "an empty stage list"],
    ["Row: A | b | c", "a third part"],
    ["Row: A | Wake", "a stage id that isn't a slug"],
    ["Row: A | one,two", "stage ids with no space after the comma"],
    ["Row: A | one, ", "a trailing comma"],
  ])("rejects %j (%s)", (text) => {
    expect(contentError(() => parseMap(FILE, rows("Row: Fine | ok", text)))).toMatchObject({ file: FILE, line: 21, field: "map" });
  });
});
