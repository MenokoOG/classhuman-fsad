import { describe, expect, it } from "vitest";
import { readSheet, type Rules } from "../../design/support/read-css";
import { classContract, hasRawColor, stageColoredText } from "../progress/support/class-contract";

const SHEETS = ["lesson.css", "blocks.css", "code.css"] as const;
const [lesson, blocks, code] = SHEETS.map(readSheet);
if (!lesson || !blocks || !code) throw new Error("the 3 sheets are read above");
const rule = (rules: Rules | undefined, selector: string): Record<string, string> => Object.fromEntries(rules?.get(selector) ?? []);
const narrow = blocks.other.get("@media (max-width: 600px)");

describe("lesson.css, blocks.css and code.css", () => {
  it("define every class the content components write, and no class they don't", () => {
    expect(classContract("content", SHEETS)).toEqual({ undefinedClasses: [], unusedSelectors: [] });
  });

  it.each(SHEETS)("%s takes every color from a token, and never a stage color as a text color", (name) => {
    const sheet = readSheet(name);
    expect(hasRawColor(sheet)).toBe(false);
    expect(stageColoredText(sheet)).toEqual([]);
    expect(sheet.dark.size).toBe(0);
  });

  it("puts white text on every stage fill, and gives each fill a fallback for a place with no stage", () => {
    for (const selector of [".lesson-head", ".stage-head", ".step-title::before"]) {
      expect(rule(lesson.base, selector).background, selector).toBe("var(--c-fill, var(--rules))");
      expect(rule(lesson.base, selector).color, selector).toBe("var(--on-fill)");
    }
    expect(rule(blocks.base, ".block-heading-anchor").background).toBe("var(--c-fill, var(--rules))");
    expect(rule(blocks.base, ".block-heading-anchor").color).toBe("var(--on-fill)");
  });

  it("never uses a stage color with no fallback", () => {
    for (const sheet of [lesson, blocks, code]) expect(sheet.text).not.toMatch(/var\(--c-(?:fill|line)\)/);
  });
});

describe("the lesson layout", () => {
  it("is 1 column, and 2 columns from 900px up", () => {
    expect(rule(lesson.base, ".lesson-cols")["grid-template-columns"]).toBe("minmax(0, 1fr)");
    expect(rule(lesson.other.get("@media (min-width: 900px)"), ".lesson-cols")["grid-template-columns"]).toBe("minmax(0, 1.35fr) minmax(0, 1fr)");
  });

  it("lands a linked step, file or anchored heading below the sticky lesson strip", () => {
    expect(rule(lesson.base, ".step")["scroll-margin-top"]).toBe("72px");
    expect(rule(code.base, ".code-box")["scroll-margin-top"]).toBe("72px");
    expect(rule(blocks.base, ".block-heading-anchor")["scroll-margin-top"]).toBe("72px");
  });

  it("stacks a stage card at 700px and the lesson header at 820px", () => {
    expect(rule(lesson.other.get("@media (max-width: 700px)"), ".stage-card")["grid-template-columns"]).toBe("minmax(0, 1fr)");
    expect(rule(lesson.other.get("@media (max-width: 820px)"), ".lesson-head-row")["grid-template-columns"]).toBe("auto minmax(0, 1fr)");
  });
});

describe("tables", () => {
  it("draw the stage's line under the whole head, an empty head cell included", () => {
    for (const cell of ["th", "td"]) expect(rule(blocks.base, `.data-table thead ${cell}`)["border-bottom"], cell).toBe("3px solid var(--c-line, var(--line))");
  });
});

describe("tables at narrow widths", () => {
  it("stack below 600px: the head goes, each row is a block, and each cell shows its data-label", () => {
    expect(rule(narrow, ".data-table thead").display).toBe("none");
    expect(rule(narrow, ".data-table tr").display).toBe("grid");
    expect(rule(narrow, ".data-table td").display).toBe("flow-root");
    expect(rule(narrow, ".data-table td[data-label]::before").content).toBe("attr(data-label)");
  });

  it("hide an empty cell, and turn a group row into a heading line", () => {
    expect(rule(narrow, ".data-table td:empty").display).toBe("none");
    expect(rule(narrow, ".data-table .group th").display).toBe("block");
  });
});

describe("code boxes", () => {
  it("scroll inside themselves", () => {
    expect(rule(code.base, ".code-box pre").overflow).toBe("auto");
    expect(rule(code.base, ".code-box pre")["max-height"]).toBe("70vh");
  });

  it("draw the code's focus ring inside the box, in 2 colors, because the box clips its edge", () => {
    expect(rule(code.base, ".code-box").overflow).toBe("hidden");
    expect(rule(code.base, ".code-box pre:focus-visible")).toEqual({ "outline-offset": "-3px", "box-shadow": "inset 0 0 0 5px var(--bg)" });
  });

  it("make the copy button at least 24px tall everywhere", () => {
    expect(rule(code.base, ".code-box button")["min-height"]).toBe("44px");
    expect(rule(code.base, ".command button")["min-height"]).toBe("36px");
  });

  it("color highlighted code from the 5 code tokens", () => {
    expect(rule(code.base, ".hljs-keyword").color).toBe("var(--kw)");
    expect(rule(code.base, ".hljs-string").color).toBe("var(--str)");
    expect(rule(code.base, ".hljs-comment").color).toBe("var(--com)");
    expect(rule(code.base, ".hljs-title").color).toBe("var(--fn)");
    expect(rule(code.base, ".hljs-number").color).toBe("var(--num)");
  });
});
