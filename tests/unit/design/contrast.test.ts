import { describe, expect, it } from "vitest";
import { contrast, over, parseColor, type Color } from "./support/color-math";
import { HERO_SKY, INK_SURFACES, stageColors, THEMES, token } from "./support/palette";
import type { Theme } from "./support/read-css";
import { STAGE_TABLE } from "./support/stage-table";

/** WCAG 2.2 AA: 1.4.3 for text, 1.4.11 for the marks of a control and for focus marks. */
const TEXT = 4.5;
const MARK = 3;

const WHITE = parseColor("#ffffff");
const BLACK = parseColor("#000000");
const light = stageColors("light");
const dark = stageColors("dark");

/** Every background a focus ring can land on in one theme. */
function backgrounds(theme: Theme): Color[] {
  const stages = stageColors(theme).flatMap(({ fill, tint, soft, wash }) => [fill, tint, soft, wash]);
  const panel = token(theme, "--hero-panel");
  const hero = [...HERO_SKY, WHITE, BLACK].flatMap((under) => [under, over(panel, under)]);
  const named = [...INK_SURFACES, "--code", "--rules", "--hero-bg", "--hero-cta"].map((name) => token(theme, name));
  return [...named, ...stages, ...hero];
}

/** The ring is 2 colors, so a background only has to contrast with 1 of them. */
const ringContrast = (theme: Theme, background: Color): number =>
  Math.max(contrast(token(theme, "--ink"), background), contrast(token(theme, "--bg"), background));

describe("contrast math", () => {
  it("gives 21 for black on white and 1 for a color on itself", () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 10);
    expect(contrast(WHITE, WHITE)).toBe(1);
  });

  it("refuses a color it can't read and a see-through color it can't measure", () => {
    expect(() => parseColor("red")).toThrow(/Can't read the color "red"/);
    expect(() => contrast(parseColor("rgb(0 0 0 / 0.5)"), WHITE)).toThrow(/opaque/);
  });
});

describe.each(THEMES)("text contrast, %s theme", (theme) => {
  it("--ink passes on every section background", () => {
    for (const surface of INK_SURFACES) expect(contrast(token(theme, "--ink"), token(theme, surface)), surface).toBeGreaterThanOrEqual(TEXT);
  });

  it("--mute passes on every section background", () => {
    for (const surface of INK_SURFACES) expect(contrast(token(theme, "--mute"), token(theme, surface)), surface).toBeGreaterThanOrEqual(TEXT);
  });

  it("the 5 code colors and --ink pass on the code background", () => {
    for (const name of ["--ink", "--kw", "--str", "--com", "--fn", "--num"]) {
      expect(contrast(token(theme, name), token(theme, "--code")), name).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it("the check label passes on the check line", () => {
    expect(contrast(token(theme, "--check-ink"), token(theme, "--check"))).toBeGreaterThanOrEqual(TEXT);
  });

  it("white passes on the rules band and on every stage fill", () => {
    const white = token(theme, "--on-fill");
    expect(contrast(white, token(theme, "--rules"))).toBeGreaterThanOrEqual(TEXT);
    for (const { id, fill } of stageColors(theme)) expect(contrast(white, fill), id).toBeGreaterThanOrEqual(TEXT);
  });

  it("--ink passes on every stage tint, soft tint and wash", () => {
    const ink = token(theme, "--ink");
    for (const { id, tint, soft, wash } of stageColors(theme)) {
      for (const surface of [tint, soft, wash]) expect(contrast(ink, surface), id).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it("the hero buttons pass", () => {
    const ink = token(theme, "--hero-cta-ink");
    expect(contrast(ink, token(theme, "--hero-cta"))).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(ink, WHITE)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe.each(THEMES)("mark contrast, %s theme", (theme) => {
  it("every stage line passes on the page, on a band, and on its own tints", () => {
    const surfaces = ["--bg", "--alt", "--band-finder", "--band-map"].map((name) => token(theme, name));
    for (const { id, line, tint, soft, wash } of stageColors(theme)) {
      for (const surface of [...surfaces, tint, soft, wash]) expect(contrast(line, surface), id).toBeGreaterThanOrEqual(MARK);
    }
  });

  it("the focus ring passes on every background in the palette", () => {
    for (const background of backgrounds(theme)) expect(ringContrast(theme, background)).toBeGreaterThanOrEqual(MARK);
  });
});

describe("spec 7.2, the stage table recomputed", () => {
  it.each(STAGE_TABLE)("$id", (row) => {
    const inLight = light.find(({ id }) => id === row.id);
    const inDark = dark.find(({ id }) => id === row.id);
    if (!inLight || !inDark) throw new Error(`No colors for ${row.id}.`);
    expect(contrast(WHITE, inLight.fill).toFixed(2)).toBe(row.whiteOnFill);
    expect(contrast(WHITE, inDark.fill).toFixed(2)).toBe(row.whiteOnFill);
    expect(contrast(inDark.line, token("dark", "--alt")).toFixed(2)).toBe(row.darkLineOnAlt);
    expect(contrast(inDark.line, inDark.tint).toFixed(2)).toBe(row.darkLineOnTint);
  });
});

describe("spec 7.3, the faults fixed", () => {
  it("dark borders reach 4.15 on their tint", () => {
    expect(Math.min(...dark.map(({ line, tint }) => contrast(line, tint)))).toBeGreaterThanOrEqual(4.15);
  });

  it("dark marks reach 4.61 on --alt and 4.98 on --bg", () => {
    // 4.606 is the lowest, and the spec writes it as 4.61, so the floor here is the rounded figure.
    expect(Math.min(...dark.map(({ line }) => contrast(line, token("dark", "--alt")))).toFixed(2)).toBe("4.61");
    expect(Math.min(...dark.map(({ line }) => contrast(line, token("dark", "--bg"))))).toBeGreaterThanOrEqual(4.98);
  });

  it.each(THEMES)("hero text on the panel reaches 7.2 over any color, white included (%s)", (theme) => {
    const panel = token(theme, "--hero-panel");
    const ink = token(theme, "--hero-ink");
    expect(contrast(ink, over(panel, WHITE)).toFixed(2)).toBe("7.20");
    for (const under of [...HERO_SKY, BLACK]) expect(contrast(ink, over(panel, under))).toBeGreaterThan(7.2);
  });

  it.each(THEMES)("the hero brand line on the panel reaches 5.33 (%s)", (theme) => {
    const panel = token(theme, "--hero-panel");
    const brand = token(theme, "--hero-brand");
    expect(contrast(brand, over(panel, WHITE)).toFixed(2)).toBe("5.33");
    for (const under of [...HERO_SKY, BLACK]) expect(contrast(brand, over(panel, under))).toBeGreaterThan(5.33);
  });

  it("the light comment color is 5.58 on the code background", () => {
    expect(contrast(token("light", "--com"), token("light", "--code")).toFixed(2)).toBe("5.58");
  });

  it("the focus ring reaches 4.92 on every light background", () => {
    expect(Math.min(...backgrounds("light").map((background) => ringContrast("light", background)))).toBeGreaterThanOrEqual(4.92);
  });

  it("the focus ring's lowest dark figure is 4.21, on the red stage fill", () => {
    // The spec says 4.92 for both themes. That holds in light. In dark, --ink is #e9edf2 where the
    // spec's figure used white, so the ring is 4.21 to 5.00 on the 9 fills. Still over the 3 to 1 target.
    const onFills = dark.map(({ id, fill }) => ({ id, ratio: ringContrast("dark", fill) }));
    const lowest = onFills.reduce((a, b) => (a.ratio <= b.ratio ? a : b));
    expect(lowest.id).toBe("open-the-earth-link");
    expect(lowest.ratio.toFixed(2)).toBe("4.21");
    expect(Math.min(...backgrounds("dark").map((background) => ringContrast("dark", background))).toFixed(2)).toBe("4.21");
  });
});
