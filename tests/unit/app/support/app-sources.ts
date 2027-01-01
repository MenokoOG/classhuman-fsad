import { readdirSync, readFileSync } from "node:fs";

const APP = "src/app";

export interface AppSource { readonly file: string; readonly text: string }

/** Every `.ts` and `.tsx` file under `src/app`, with its path from the repo root. */
export function appSources(folder: string = APP): AppSource[] {
  return readdirSync(folder, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const file = `${folder}/${entry.name}`;
      if (entry.isDirectory()) return appSources(file);
      return /\.tsx?$/.test(entry.name) ? [{ file, text: readFileSync(file, "utf8") }] : [];
    });
}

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
export function classesIn(text: string): string[] {
  return classValues(text).flatMap((value) =>
    [...value.matchAll(/"([^"]*)"|`([^`]*)`/g)].flatMap((literal) => (literal[1] ?? literal[2] ?? "").replace(/\$\{[^}]*\}/g, " ").split(/\s+/).filter(Boolean)),
  );
}
