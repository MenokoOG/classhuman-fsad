import { describe, expect, it } from "vitest";
import { parseInline } from "@/content/parse-inline";
import { lineOf, rememberLine } from "@/content/source-lines";
import { FILE } from "../../fixtures/content/helpers";

describe("rememberLine and lineOf", () => {
  it("gives back the value it was given, and then knows its line", () => {
    const hit = { lessonId: "m1" };
    expect(rememberLine(hit, 12)).toBe(hit);
    expect(lineOf(hit)).toBe(12);
  });

  it("says 0, the file as a whole, for a value no parser placed", () => {
    expect(lineOf({ lessonId: "m1" })).toBe(0);
    expect(lineOf([])).toBe(0);
  });

  it("keeps 2 equal values apart, because it goes by the object and not by what it holds", () => {
    const first = rememberLine({ id: "a" }, 3);
    const second = rememberLine({ id: "a" }, 9);
    expect([lineOf(first), lineOf(second)]).toEqual([3, 9]);
  });

  it("keeps the newest line for a value placed twice", () => {
    const row = rememberLine({ title: "Row" }, 4);
    rememberLine(row, 5);
    expect(lineOf(row)).toBe(5);
  });

  it("adds nothing to the value, so a parsed tree still equals its plain form", () => {
    expect(rememberLine({ id: "a" }, 3)).toEqual({ id: "a" });
    expect(Object.keys(rememberLine({ id: "a" }, 3))).toEqual(["id"]);
  });
});

describe("parseInline and the line table", () => {
  it("remembers the line of every run of inline text it returns", () => {
    expect(lineOf(parseInline(FILE, 33, "Fix", "Read the error."))).toBe(33);
    expect(lineOf(parseInline(FILE, 7, "paragraph", "A [link](lesson:m1)."))).toBe(7);
  });
});
