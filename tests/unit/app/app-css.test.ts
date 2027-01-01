import { describe, expect, it } from "vitest";
import { classNames, readSheet, type Rules, type Sheet } from "../design/support/read-css";
import { appSources, classesIn } from "./support/app-sources";

const layout = readSheet("layout.css");
const hero = readSheet("hero.css");
const sheets: readonly (readonly [string, Sheet])[] = [["layout.css", layout], ["hero.css", hero]];

/** The class names every unit may use. The stage classes come from `stageClass()`. `birds` is written by the hero scene. */
const SHARED = ["band", "band-alt", "wrap", "visually-hidden", "skip-link"];

const sources = appSources();
const used = new Set(sources.flatMap((source) => classesIn(source.text)));
const styled = new Set([...classNames(layout), ...classNames(hero)]);
const allRules = (sheet: Sheet): Rules[] => [sheet.base, sheet.dark, ...sheet.other.values()];
const rule = (sheet: Sheet, selector: string): Record<string, string> => Object.fromEntries(sheet.base.get(selector) ?? []);
const narrow = (sheet: Sheet, selector: string): Record<string, string> => Object.fromEntries(sheet.other.get("@media (max-width: 700px)")?.get(selector) ?? []);

describe("the app's class names", () => {
  it("finds the class names the routes write", () => {
    expect(used.has("hero")).toBe(true);
    expect(used.size).toBeGreaterThan(10);
  });

  it("has a rule in layout.css or hero.css for every class a route writes", () => {
    expect([...used].filter((name) => !styled.has(name) && !SHARED.includes(name)).sort()).toEqual([]);
  });

  it("has no rule for a class that no route writes, but the hero scene's birds", () => {
    expect([...styled].filter((name) => !used.has(name)).sort()).toEqual(["birds"]);
  });

  it("leaves the shared names and the stage classes to the base styles", () => {
    expect([...styled].filter((name) => SHARED.includes(name) || name.startsWith("stage-"))).toEqual([]);
  });
});

describe("the app's files", () => {
  it("write no style attribute and no raw HTML", () => {
    expect(sources.filter((source) => /style=|dangerouslySetInnerHTML|innerHTML/.test(source.text)).map((source) => source.file)).toEqual([]);
  });

  it("stay small: a route file is under 200 lines", () => {
    expect(sources.filter((source) => source.text.split("\n").length > 200).map((source) => source.file)).toEqual([]);
  });
});

describe.each(sheets)("%s", (_name, sheet) => {
  it("takes every color from a token", () => {
    expect(sheet.text).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(sheet.text).not.toMatch(/\brgba?\(/);
    expect(sheet.text).not.toContain("light-dark(");
  });

  it("never uses a stage color as a text color", () => {
    for (const rules of allRules(sheet)) {
      for (const [selector, declarations] of rules) expect(declarations.get("color") ?? "", selector).not.toContain("--c-");
    }
  });
});

describe("hero.css", () => {
  it("makes the hero at least min(88vh, 760px) tall, and 680px on a narrow screen", () => {
    expect(rule(hero, ".hero")["min-height"]).toBe("min(88vh, 760px)");
    expect(narrow(hero, ".hero")["min-height"]).toBe("680px");
  });

  it("hides the birds on a narrow screen", () => {
    expect(narrow(hero, ".birds").display).toBe("none");
  });

  it("fills the hero with the scene", () => {
    expect(rule(hero, ".hero > svg")).toMatchObject({ position: "absolute", inset: "0", width: "100%", height: "100%" });
    expect(rule(hero, ".hero").overflow).toBe("hidden");
  });

  it("sets the hero's words on the dark panel, in the colors the contrast test measures", () => {
    expect(rule(hero, ".hero-panel").background).toBe("var(--hero-panel)");
    expect(rule(hero, ".hero").color).toBe("var(--hero-ink)");
    expect(rule(hero, ".hero").background).toBe("var(--hero-bg)");
    expect(rule(hero, ".hero-brand").color).toBe("var(--hero-brand)");
  });

  it("makes each hero button at least 48px tall, in the button colors the contrast test measures", () => {
    expect(rule(hero, ".hero-cta a")["min-height"]).toBe("48px");
    expect(rule(hero, ".hero-start")).toMatchObject({ background: "var(--hero-cta)", color: "var(--hero-cta-ink)" });
    expect(rule(hero, ".hero-path")).toMatchObject({ background: "var(--hero-ink)", color: "var(--hero-cta-ink)" });
  });
});

describe("layout.css", () => {
  it("fills each named band from its token", () => {
    expect(rule(layout, ".map-band").background).toBe("var(--band-map)");
    expect(rule(layout, ".setup-band").background).toBe("var(--band-setup)");
    expect(rule(layout, ".rules-band")).toMatchObject({ background: "var(--rules)", color: "var(--on-fill)" });
  });
});
