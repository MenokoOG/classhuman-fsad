import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Selector to its declarations. */
export type Rules = Map<string, Map<string, string>>;

export interface Sheet {
  /** Rules outside any at-rule. These are the light theme. */
  readonly base: Rules;
  /** Rules inside `@media (prefers-color-scheme: dark)`. */
  readonly dark: Rules;
  /** Rules inside any other at-rule, keyed by the at-rule's own text. */
  readonly other: Map<string, Rules>;
  readonly text: string;
}

export type Theme = "light" | "dark";

const STYLES = fileURLToPath(new URL("../../../../src/styles/", import.meta.url));

function addRule(rules: Rules, prelude: string, body: string): void {
  for (const selector of prelude.split(",").map((part) => part.trim().replace(/\s+/g, " "))) {
    const declarations = rules.get(selector) ?? new Map<string, string>();
    for (const line of body.split(";")) {
      const colon = line.indexOf(":");
      if (colon > 0) declarations.set(line.slice(0, colon).trim(), line.slice(colon + 1).trim().replace(/\s+/g, " "));
    }
    rules.set(selector, declarations);
  }
}

/** Splits CSS into `prelude { body }` pairs at one nesting level. */
function blocks(css: string): { prelude: string; body: string }[] {
  const found: { prelude: string; body: string }[] = [];
  let cursor = 0;
  while (cursor < css.length) {
    const open = css.indexOf("{", cursor);
    if (open < 0) break;
    let depth = 1;
    let close = open + 1;
    while (depth > 0 && close < css.length) {
      if (css[close] === "{") depth += 1;
      if (css[close] === "}") depth -= 1;
      close += 1;
    }
    if (depth !== 0) throw new Error("Unbalanced braces in CSS.");
    found.push({ prelude: css.slice(cursor, open).trim(), body: css.slice(open + 1, close - 1) });
    cursor = close;
  }
  return found;
}

export function parseSheet(text: string): Sheet {
  const css = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const sheet: Sheet = { base: new Map(), dark: new Map(), other: new Map(), text: css };
  for (const { prelude, body } of blocks(css)) {
    if (!prelude.startsWith("@")) {
      addRule(sheet.base, prelude, body);
      continue;
    }
    const isDark = /^@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)$/.test(prelude);
    const target = isDark ? sheet.dark : (sheet.other.get(prelude) ?? new Map<string, Map<string, string>>());
    if (!isDark) sheet.other.set(prelude, target);
    for (const inner of blocks(body)) addRule(target, inner.prelude, inner.body);
  }
  return sheet;
}

/** Reads one file of `src/styles`. */
export function readSheet(name: string): Sheet {
  return parseSheet(readFileSync(`${STYLES}${name}`, "utf8"));
}

/** What a selector's custom properties are in a theme: the base values, with the dark block's on top. */
export function declared(sheet: Sheet, selector: string, theme: Theme): Map<string, string> {
  const merged = new Map(sheet.base.get(selector));
  if (theme === "dark") for (const [name, value] of sheet.dark.get(selector) ?? []) merged.set(name, value);
  return merged;
}

/** One value, or an error that names what's missing. */
export function valueOf(sheet: Sheet, selector: string, theme: Theme, property: string): string {
  const value = declared(sheet, selector, theme).get(property);
  if (value === undefined) throw new Error(`${selector} has no ${property} in the ${theme} theme.`);
  return value;
}

/** Every class name that appears in any selector of the sheet. */
export function classNames(sheet: Sheet): Set<string> {
  const names = new Set<string>();
  const selectors = [...sheet.base.keys(), ...sheet.dark.keys(), ...[...sheet.other.values()].flatMap((rules) => [...rules.keys()])];
  for (const selector of selectors) for (const match of selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) if (match[1]) names.add(match[1]);
  return names;
}
