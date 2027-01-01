import { describe, expect, it } from "vitest";
import { classNames, readSheet, valueOf } from "./support/read-css";

const sheet = readSheet("tokens.css");

/** Each themed token: its name, its light value, its dark value. */
const THEMED: readonly (readonly [string, string, string])[] = [
  ["--bg", "#ffffff", "#0e1116"],
  ["--alt", "#f4f5f7", "#151a21"],
  ["--ink", "#111418", "#e9edf2"],
  ["--mute", "#4b5563", "#a3adba"],
  ["--line", "#d9dde3", "#2a313b"],
  ["--code", "#f6f7f9", "#0a0d11"],
  ["--kw", "#c4161c", "#ff7b72"],
  ["--str", "#0a5c36", "#7ee2a8"],
  ["--com", "#5b6472", "#8b949e"],
  ["--fn", "#0a49c9", "#79b8ff"],
  ["--num", "#9a5b00", "#ffc66d"],
  ["--tint", "9%", "18%"],
  ["--soft", "18%", "32%"],
  ["--wash", "4%", "8%"],
  ["--band-setup", "#dcebff", "#0d1a30"],
  ["--band-tested", "#d9f3e4", "#0c2118"],
  ["--band-finder", "#ffe6ef", "#260f19"],
  ["--band-about", "#efe6ff", "#190f2b"],
  ["--band-map", "#fff3d1", "#1c1409"],
  ["--check", "#dff5e6", "#10291b"],
  ["--check-ink", "#00633a", "#7ee2a8"],
  ["--note", "#fff1bf", "#2b2410"],
  ["--note-line", "#e8cc62", "#5c4c1a"],
  ["--note-warn", "#ffe1dd", "#34130f"],
  ["--note-warn-line", "#f0a49b", "#7a2c24"],
  ["--note-pause", "#dff5e6", "#10291b"],
  ["--note-pause-line", "#9ed8b3", "#245c3b"],
];

/** The same in both themes. */
const FIXED: readonly (readonly [string, string])[] = [
  ["--rules", "#c04a00"],
  ["--on-fill", "#ffffff"],
  ["--hero-bg", "#2a0f3d"],
  ["--hero-ink", "#ffffff"],
  ["--hero-brand", "#ffd98a"],
  ["--hero-panel", "rgb(26 9 40 / 0.7)"],
  ["--hero-cta", "#ffd23f"],
  ["--hero-cta-ink", "#2a0f3d"],
];

describe("tokens.css", () => {
  it("holds the light and dark value of every themed token", () => {
    for (const [name, light, dark] of THEMED) {
      expect(valueOf(sheet, ":root", "light", name), name).toBe(light);
      expect(valueOf(sheet, ":root", "dark", name), name).toBe(dark);
    }
  });

  it("keeps the rules band and the hero colors the same in both themes", () => {
    for (const [name, value] of FIXED) {
      expect(valueOf(sheet, ":root", "light", name), name).toBe(value);
      expect(sheet.dark.get(":root")?.has(name), name).toBe(false);
    }
  });

  it("sets tokens on :root only, by system theme, with no toggle", () => {
    expect([...sheet.base.keys()]).toEqual([":root"]);
    expect([...sheet.dark.keys()]).toEqual([":root"]);
    expect(sheet.other.size).toBe(0);
    expect(classNames(sheet).size).toBe(0);
    expect(sheet.text).not.toContain("data-theme");
  });

  it("names the 3 font families the layout loads", () => {
    expect(valueOf(sheet, ":root", "light", "--font-display")).toMatch(/^"Chakra Petch", "Chakra Petch Fallback", Figtree, /);
    expect(valueOf(sheet, ":root", "light", "--font-body")).toMatch(/^Figtree, "Figtree Fallback", /);
    expect(valueOf(sheet, ":root", "light", "--font-mono")).toMatch(/^"JetBrains Mono", /);
  });
});
