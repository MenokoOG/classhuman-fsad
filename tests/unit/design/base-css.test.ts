import { describe, expect, it } from "vitest";
import { classNames, readSheet } from "./support/read-css";

const sheet = readSheet("base.css");
const rule = (selector: string): Record<string, string> => Object.fromEntries(sheet.base.get(selector) ?? []);

describe("base.css", () => {
  it("defines the 5 shared classes of spec 7.7 and the weights bar, and no other class", () => {
    expect([...classNames(sheet)].sort()).toEqual(["band", "band-alt", "bar", "skip-link", "visually-hidden", "wrap"]);
  });

  it("draws a 2-color focus ring from --ink and --bg", () => {
    expect(rule(":focus-visible")).toEqual({
      outline: "3px solid var(--ink)",
      "outline-offset": "2px",
      "box-shadow": "0 0 0 2px var(--bg)",
    });
  });

  it("turns off every transition and animation under reduced motion", () => {
    const reduced = sheet.other.get("@media (prefers-reduced-motion: reduce)");
    const all = Object.fromEntries(reduced?.get("*") ?? []);
    expect(all.transition).toBe("none !important");
    expect(all.animation).toBe("none !important");
    expect(all["scroll-behavior"]).toBe("auto !important");
    expect(reduced?.has("*::before")).toBe(true);
    expect(reduced?.has("*::after")).toBe(true);
  });

  it("takes every color from a token", () => {
    expect(sheet.text).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(sheet.text).not.toMatch(/\brgba?\(/);
    expect(sheet.text).not.toContain("light-dark(");
  });

  it("never uses a stage color as a text color", () => {
    for (const rules of [sheet.base, sheet.dark, ...sheet.other.values()]) {
      for (const [selector, declarations] of rules) expect(declarations.get("color") ?? "", selector).not.toContain("--c-");
    }
  });

  it("follows the system theme and lets nothing scroll the page sideways", () => {
    expect(rule(":root")["color-scheme"]).toBe("light dark");
    expect(rule("body")["overflow-x"]).toBe("clip");
    expect(rule("pre")["overflow-x"]).toBe("auto");
  });

  it("keeps the skip link off screen until it has focus", () => {
    expect(rule(".skip-link").position).toBe("absolute");
    expect(rule(".skip-link:focus").top).toBe("8px");
  });
});
