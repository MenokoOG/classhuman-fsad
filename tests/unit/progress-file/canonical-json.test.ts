import { describe, expect, it } from "vitest";
import { canonicalJson, canonicalProgressJson } from "@/progress-file/canonical-json";
import { TYPICAL } from "../../fixtures/progress-samples";

describe("canonicalJson", () => {
  it("sorts object keys at every depth and adds no whitespace", () => {
    expect(canonicalJson({ b: 1, a: { d: [true, null], c: "x" } })).toBe('{"a":{"c":"x","d":[true,null]},"b":1}');
  });

  it("gives the same text whatever order the keys were added in", () => {
    expect(canonicalJson({ one: 1, two: 2, three: 3 })).toBe(canonicalJson({ three: 3, two: 2, one: 1 }));
  });

  it("sorts keys by UTF-16 code unit, so a key past the BMP comes before U+FF5E", () => {
    expect(canonicalJson({ "\uFF5E": 2, "\u{1F600}": 1, z: 3 })).toBe('{"z":3,"\u{1F600}":1,"\uFF5E":2}');
  });

  it("keeps array order", () => {
    expect(canonicalJson([3, 1, 2])).toBe("[3,1,2]");
  });

  it("escapes strings as JSON does", () => {
    expect(canonicalJson('a"b\n')).toBe('"a\\"b\\n"');
  });

  it("refuses a number JSON cannot carry", () => {
    expect(() => canonicalJson({ score: Number.NaN })).toThrow(RangeError);
    expect(() => canonicalJson([Number.POSITIVE_INFINITY])).toThrow(RangeError);
  });
});

describe("canonicalProgressJson", () => {
  it("holds the 6 state fields, keys sorted, for the typical state", () => {
    expect(canonicalProgressJson(TYPICAL)).toBe(
      '{"completedLessons":["cap","m1"],"courseId":"test-course","courseVersion":"1.0.0",' +
        '"doneSteps":["m1-s1","m2-s1"],"formatVersion":1,"metCriteria":["cap-c2"]}',
    );
  });

  it("does not depend on the order of any of the 3 lists", () => {
    const shuffled = { ...TYPICAL, completedLessons: ["m1", "cap"], doneSteps: ["m2-s1", "m1-s1"], metCriteria: ["cap-c2"] };
    expect(canonicalProgressJson(shuffled)).toBe(canonicalProgressJson(TYPICAL));
  });

  it("leaves out anything else a caller's object carries", () => {
    const wider = { ...TYPICAL, appVersion: "9.9.9", exportedAt: "2026-12-31T18:04:05.000Z" };
    expect(canonicalProgressJson(wider)).toBe(canonicalProgressJson(TYPICAL));
  });

  it("changes when any list changes", () => {
    const base = canonicalProgressJson(TYPICAL);
    expect(canonicalProgressJson({ ...TYPICAL, doneSteps: ["m1-s1"] })).not.toBe(base);
    expect(canonicalProgressJson({ ...TYPICAL, metCriteria: [] })).not.toBe(base);
    expect(canonicalProgressJson({ ...TYPICAL, completedLessons: ["cap"] })).not.toBe(base);
  });
});
