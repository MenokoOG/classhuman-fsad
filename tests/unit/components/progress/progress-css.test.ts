import { describe, expect, it } from "vitest";
import { readSheet } from "../../design/support/read-css";
import { classContract, hasRawColor, stageColoredText } from "./support/class-contract";

const sheet = readSheet("progress.css");
const rule = (selector: string): Record<string, string> => Object.fromEntries(sheet.base.get(selector) ?? []);

describe("progress.css", () => {
  it("defines every class the progress components write, and no class they don't", () => {
    expect(classContract("progress", ["progress.css"])).toEqual({ undefinedClasses: [], unusedSelectors: [] });
  });

  it("takes every color from a token, and never a stage color as a text color", () => {
    expect(hasRawColor(sheet)).toBe(false);
    expect(stageColoredText(sheet)).toEqual([]);
  });

  it("makes a box at least 24px square, and a box with its label at least 44px tall", () => {
    expect(rule(".box")["min-height"]).toBe("44px");
    expect(rule(".box input").width).toBe("24px");
    expect(rule(".box input").height).toBe("24px");
  });

  it("makes every button and the file input at least 44px tall", () => {
    expect(rule(".progress-button")["min-height"]).toBe("44px");
    expect(rule(".file-pick input")["min-height"]).toBe("44px");
  });

  it("colors a bar segment from its stage class, with a fallback where there is none", () => {
    expect(rule(".course-bar .on").background).toBe("var(--c-line, var(--ink))");
    expect(rule(".course-bar span").background).toContain("var(--c-line, var(--mute))");
  });
});
