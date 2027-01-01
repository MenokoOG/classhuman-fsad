import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { classNames, readSheet, type Sheet } from "../../../design/support/read-css";

/** The class names every unit may use. `src/styles/base.css` and `stages.css` define them. */
const SHARED = new Set(["band", "band-alt", "wrap", "visually-hidden", "skip-link", "birds", "bar"]);
const isShared = (name: string): boolean => SHARED.has(name) || name.startsWith("stage-");

const COMPONENTS = fileURLToPath(new URL("../../../../../src/components/", import.meta.url));

/** The source of every component file in 1 folder of `src/components`, by file name. */
export function componentSources(folder: string): Map<string, string> {
  const names = readdirSync(`${COMPONENTS}${folder}`).filter((name) => name.endsWith(".tsx")).sort();
  return new Map(names.map((name) => [name, readFileSync(`${COMPONENTS}${folder}/${name}`, "utf8")]));
}

/** Every class name written as a `className="..."` literal in these sources. */
export function literalClasses(sources: Map<string, string>): Set<string> {
  const found = new Set<string>();
  for (const text of sources.values()) {
    for (const match of text.matchAll(/className="([^"]*)"/g)) for (const name of (match[1] ?? "").split(/\s+/)) if (name !== "") found.add(name);
  }
  return found;
}

/** True when some source holds `name` as a whole word inside a quoted or backtick string. */
export function isWritten(sources: Map<string, string>, name: string): boolean {
  const word = new RegExp(`["\`'][^"\`'\\n]*(?<![\\w-])${name}(?![\\w-])[^"\`'\\n]*["\`']`);
  return [...sources.values()].some((text) => word.test(text));
}

export interface Contract {
  /** Classes a component writes that no sheet of the unit defines. */
  readonly undefinedClasses: string[];
  /** Class selectors in the unit's sheets that no component of the unit writes. */
  readonly unusedSelectors: string[];
}

/**
 * Check a unit's side of the class contract: what its components write, its
 * sheets define, and what its sheets define, its components write. Names
 * that start with `hljs-` come from the highlighter, so they need no component.
 */
export function classContract(folder: string, sheetNames: readonly string[]): Contract {
  const sources = componentSources(folder);
  const sheets: Sheet[] = sheetNames.map(readSheet);
  const defined = new Set(sheets.flatMap((sheet) => [...classNames(sheet)]));
  return {
    undefinedClasses: [...literalClasses(sources)].filter((name) => !defined.has(name) && !isShared(name)).sort(),
    unusedSelectors: [...defined].filter((name) => !name.startsWith("hljs-") && !isShared(name) && !isWritten(sources, name)).sort(),
  };
}

/** Every `color` declaration in a sheet, as `selector: value`, that takes a stage color. A stage color is never a text color. */
export function stageColoredText(sheet: Sheet): string[] {
  const found: string[] = [];
  for (const rules of [sheet.base, sheet.dark, ...sheet.other.values()]) {
    for (const [selector, declarations] of rules) {
      const color = declarations.get("color") ?? "";
      if (color.includes("--c-")) found.push(`${selector}: ${color}`);
    }
  }
  return found;
}

/** True when a sheet writes a color itself, where it should name a token. */
export function hasRawColor(sheet: Sheet): boolean {
  return /#[0-9a-f]{3,8}\b/i.test(sheet.text) || /\brgba?\(/.test(sheet.text) || sheet.text.includes("light-dark(");
}
