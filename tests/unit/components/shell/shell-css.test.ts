import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classNames, readSheet, type Rules, type Sheet } from "../../design/support/read-css";

const SHELL = "src/components/shell";
const shell = readSheet("shell.css");
const map = readSheet("map.css");
const sheets: readonly (readonly [string, Sheet])[] = [["shell.css", shell], ["map.css", map]];

/** The 5 class names every unit may use, and the stage classes, which come from `stageClass()`. */
const SHARED = ["band", "band-alt", "wrap", "visually-hidden", "skip-link"];

const sources = readdirSync(SHELL).filter((name) => name.endsWith(".tsx")).map((name) => ({ name, text: readFileSync(`${SHELL}/${name}`, "utf8") }));

/** The text of every `className` value in a source file: `"..."` as written, or what sits between `{` and its own `}`. */
function classValues(text: string): string[] {
  const values: string[] = [];
  for (const found of text.matchAll(/className=(?:"([^"]*)"|\{)/g)) {
    if (found[1] !== undefined) {
      values.push(`"${found[1]}"`);
      continue;
    }
    let depth = 1;
    let at = found.index + found[0].length;
    const from = at;
    while (depth > 0 && at < text.length) {
      if (text[at] === "{") depth += 1;
      if (text[at] === "}") depth -= 1;
      at += 1;
    }
    values.push(text.slice(from, at - 1));
  }
  return values;
}

/** Every class name written in a source file. A `${...}` part of a template is a stage class, and is left out. */
function classesIn(text: string): string[] {
  return classValues(text).flatMap((value) =>
    [...value.matchAll(/"([^"]*)"|`([^`]*)`/g)].flatMap((literal) => (literal[1] ?? literal[2] ?? "").replace(/\$\{[^}]*\}/g, " ").split(/\s+/).filter(Boolean)),
  );
}

const used = new Set(sources.flatMap((source) => classesIn(source.text)));
const styled = new Set([...classNames(shell), ...classNames(map)]);
const allRules = (sheet: Sheet): Rules[] => [sheet.base, sheet.dark, ...sheet.other.values()];
const rule = (sheet: Sheet, selector: string): Record<string, string> => Object.fromEntries(sheet.base.get(selector) ?? []);

describe("the shell's class names", () => {
  it("finds the class names the components write", () => {
    expect(classesIn('<a className="map-link" /><li className={`map-stop ${stageClass(stop.stageId)}`} /><b className={small ? "a b" : "a"} />')).toEqual(["map-link", "map-stop", "a", "b", "a"]);
    expect(used.size).toBeGreaterThan(20);
  });

  it("has a rule in shell.css or map.css for every class a shell component writes", () => {
    expect([...used].filter((name) => !styled.has(name) && !SHARED.includes(name)).sort()).toEqual([]);
  });

  it("has no rule for a class that no shell component writes", () => {
    expect([...styled].filter((name) => !used.has(name)).sort()).toEqual([]);
  });

  it("keeps the map's classes in map.css and leaves the shared names to the base styles", () => {
    expect([...classNames(map)].filter((name) => !name.startsWith("map-") && name !== "flight-map" && name !== "done-mark")).toEqual([]);
    expect([...styled].filter((name) => SHARED.includes(name) || name.startsWith("stage-"))).toEqual([]);
  });
});

describe("the shell's components", () => {
  it("write no style attribute and no raw HTML", () => {
    expect(sources.filter((source) => /style=|dangerouslySetInnerHTML|innerHTML/.test(source.text)).map((source) => source.name)).toEqual([]);
  });

  it("stay small: 1 job per file", () => {
    expect(sources.filter((source) => source.text.split("\n").length > 150).map((source) => source.name)).toEqual([]);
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

  it("never takes the focus ring away", () => {
    for (const rules of allRules(sheet)) {
      for (const [selector, declarations] of rules) {
        expect(declarations.get("outline") ?? "", selector).not.toMatch(/^(?:none|0)/);
        expect(declarations.has("outline-width"), selector).toBe(false);
      }
    }
  });
});

describe("map.css", () => {
  it("lays a row out in columns on a narrow screen, so 65 stops aren't 1 tall column", () => {
    expect(rule(map, ".map-stops")["column-width"]).toBe("130px");
    expect(rule(map, ".map-stop")["break-inside"]).toBe("avoid");
  });

  it("lays a row out across the page from 640 px, with the labels above and below by turns", () => {
    const wide = map.other.get("@media (min-width: 640px)");
    expect(Object.fromEntries(wide?.get(".map-stops") ?? []).display).toBe("flex");
    expect(Object.fromEntries(wide?.get(".map-stop:nth-child(even) .map-label") ?? [])["grid-row"]).toBe("1");
  });

  it("draws the connector to a stop in that stop's own line color, and none to the first stop of a row", () => {
    expect(rule(map, ".map-stop::before").background).toBe("var(--c-line)");
    expect(rule(map, ".map-stop:first-child::before").display).toBe("none");
  });

  it("fills the badge that follows a done mark, with white text on the stage's fill", () => {
    expect(rule(map, ".done-mark ~ .map-badge")).toMatchObject({ background: "var(--c-fill)", color: "var(--on-fill)" });
  });

  it("gives every stop a target at least 44 px tall", () => {
    expect(rule(map, ".map-link")["min-height"]).toBe("44px");
  });
});

describe("shell.css", () => {
  it("lets the lesson strip scroll sideways and never wrap", () => {
    expect(rule(shell, ".lesson-nav-list")).toMatchObject({ display: "flex", "overflow-x": "auto", "flex-wrap": "nowrap" });
    expect(rule(shell, ".lesson-nav-list > li").flex).toBe("none");
    expect(rule(shell, ".lesson-nav-text")["white-space"]).toBe("nowrap");
  });

  it("gives every link and button a target at least 44 px tall", () => {
    for (const selector of [".site-name", ".site-links a", ".lesson-nav-link", ".finder-chip", ".notes-toggle", ".update-prompt button", ".site-footer a"]) {
      expect(rule(shell, selector)["min-height"], selector).toBe("44px");
    }
  });

  it("shows white text on a stage's fill for a done lesson and a picked chip", () => {
    expect(rule(shell, ".done-mark ~ .lesson-nav-text")).toMatchObject({ background: "var(--c-fill)", color: "var(--on-fill)" });
    expect(rule(shell, '.finder-chip[aria-pressed="true"]')).toMatchObject({ background: "var(--c-fill)", color: "var(--on-fill)" });
  });

  it("marks a picked chip and the current lesson with more than a color", () => {
    expect(rule(shell, '.finder-chip[aria-pressed="true"]::before').content).toBe('""');
    expect(rule(shell, '.lesson-nav-link[aria-current="page"] .lesson-nav-text')["text-decoration"]).toContain("underline");
  });

  it("hides the chips where scripts are off, and the other situations until the script has taken over", () => {
    expect(Object.fromEntries(shell.other.get("@media (scripting: none)")?.get(".finder-chips") ?? []).display).toBe("none");
    const enabled = shell.other.get("@media (scripting: enabled)");
    expect(Object.fromEntries(enabled?.get(".finder:not(.finder-live) .finder-situation:not(:first-child)") ?? []).display).toBe("none");
    expect(Object.fromEntries(enabled?.get(".finder:not(.finder-live) .finder-question") ?? []).display).toBe("none");
  });
});
