import { describe, expect, it } from "vitest";
import { buildSteps, matchStepLine } from "@/content/parse-steps";
import type { StepLine, StepLineKey } from "@/content/parse-steps";
import type { Block } from "@/content/types";
import { contentError, FILE } from "../../fixtures/content/helpers";

const stepLine = (key: StepLineKey, text: string, line: number): StepLine => ({ kind: "step-line", key, text, line });
const paragraph = (line: number): Block => ({ kind: "paragraph", text: [{ kind: "text", text: "Text." }], line });
const text = (value: string) => [{ kind: "text", text: value }];

describe("matchStepLine", () => {
  it.each<StepLineKey>(["Step", "Break", "File", "Sub", "Check", "Fix"])("reads a %s line", (key) => {
    expect(matchStepLine(`${key}: some: text`, 7)).toEqual({ kind: "step-line", key, text: "some: text", line: 7 });
  });

  it.each(["Step:", "Step:no space", "step: lower", "Answer: x", "Check\\: escaped", " Step: indented", "Small: x"])("doesn't read %j", (line) => {
    expect(matchStepLine(line, 1)).toBeNull();
  });
});

describe("buildSteps", () => {
  it("groups lines into steps with ids from their position", () => {
    const block = buildSteps(FILE, 10, [
      stepLine("Step", "Check Node", 11),
      paragraph(13),
      stepLine("File", "f-t0-1", 15),
      stepLine("Sub", "On Linux", 17),
      stepLine("Check", "It prints `v24`.", 19),
      stepLine("Fix", "Install **it**.", 21),
      stepLine("Break", "Break it on purpose", 23),
      stepLine("Check", "It fails.", 25),
      stepLine("Fix", "Put it back.", 27),
    ], "t0");
    expect(block).toEqual({
      kind: "steps",
      line: 10,
      steps: [
        {
          id: "t0-s1", title: "Check Node", breakIt: false, line: 11,
          items: [
            paragraph(13),
            { kind: "file-ref", fileId: "f-t0-1", line: 15 },
            { kind: "sub-label", text: "On Linux", line: 17 },
            { kind: "check", text: [{ kind: "text", text: "It prints " }, { kind: "code", text: "v24" }, { kind: "text", text: "." }], line: 19 },
          ],
          fix: [{ kind: "text", text: "Install " }, { kind: "strong", children: [{ kind: "text", text: "it" }] }, { kind: "text", text: "." }],
        },
        { id: "t0-s2", title: "Break it on purpose", breakIt: true, line: 23, items: [{ kind: "check", text: text("It fails."), line: 25 }], fix: text("Put it back.") },
      ],
    });
  });

  it("keeps items after the check in order (the m1 case)", () => {
    const block = buildSteps(FILE, 1, [stepLine("Step", "A", 2), stepLine("Check", "One.", 4), paragraph(6), stepLine("Sub", "More", 8), stepLine("Fix", "Two.", 10)], "m1");
    expect(block.steps[0]?.items.map((item) => item.kind)).toEqual(["check", "paragraph", "sub-label"]);
  });

  it("keeps a step title and a sub-label as plain text", () => {
    const block = buildSteps(FILE, 1, [stepLine("Step", "Use *args* and `x`", 2), stepLine("Sub", "a [b] \\ c", 3), stepLine("Fix", "Ok.", 4)], "m1");
    expect(block.steps[0]?.title).toBe("Use *args* and `x`");
    expect(block.steps[0]?.items).toEqual([{ kind: "sub-label", text: "a [b] \\ c", line: 3 }]);
  });

  it("reads an empty container and a step with no check, which rules V5 and V6 report later", () => {
    expect(buildSteps(FILE, 1, [], "m1").steps).toEqual([]);
    expect(buildSteps(FILE, 1, [stepLine("Step", "A", 2), stepLine("Fix", "B", 4)], "m1").steps[0]?.items).toEqual([]);
  });

  it("rejects content before the first step", () => {
    expect(contentError(() => buildSteps(FILE, 1, [paragraph(2), stepLine("Step", "A", 4)], "m1"))).toMatchObject({ file: FILE, line: 2, field: "steps" });
    expect(contentError(() => buildSteps(FILE, 1, [stepLine("Check", "A", 2)], "m1")).detail).toContain("first line inside :::steps");
  });

  it("rejects a step with no fix, at the step's line", () => {
    expect(contentError(() => buildSteps(FILE, 1, [stepLine("Step", "A", 2), stepLine("Check", "B", 4)], "m1"))).toMatchObject({ line: 2, field: "steps" });
    expect(contentError(() => buildSteps(FILE, 1, [stepLine("Step", "A", 2), stepLine("Break", "B", 4), stepLine("Fix", "C", 6)], "m1"))).toMatchObject({ line: 2 });
  });

  it("rejects anything after the fix, a second fix included", () => {
    const start = [stepLine("Step", "A", 2), stepLine("Check", "B", 4), stepLine("Fix", "C", 6)];
    expect(contentError(() => buildSteps(FILE, 1, [...start, paragraph(8)], "m1"))).toMatchObject({ line: 8, field: "steps" });
    expect(contentError(() => buildSteps(FILE, 1, [...start, stepLine("Fix", "D", 8)], "m1")).detail).toContain("step's last line");
    expect(contentError(() => buildSteps(FILE, 1, [...start, stepLine("Check", "D", 8)], "m1")).line).toBe(8);
  });

  it("rejects a block a step can't hold", () => {
    const heading: Block = { kind: "heading", text: "No", anchor: null, line: 5 };
    expect(contentError(() => buildSteps(FILE, 1, [stepLine("Step", "A", 2), heading], "m1"))).toMatchObject({ line: 5, field: "heading" });
  });

  it("reports inline faults in a check or fix at their own lines", () => {
    expect(contentError(() => buildSteps(FILE, 1, [stepLine("Step", "A", 2), stepLine("Check", "a * b", 4)], "m1"))).toMatchObject({ line: 4, field: "Check" });
    expect(contentError(() => buildSteps(FILE, 1, [stepLine("Step", "A", 2), stepLine("Fix", "a ` b", 9)], "m1"))).toMatchObject({ line: 9, field: "Fix" });
  });

  it("rejects steps outside a lesson", () => {
    expect(contentError(() => buildSteps(FILE, 3, [], null))).toMatchObject({ line: 3, field: "steps" });
  });
});
