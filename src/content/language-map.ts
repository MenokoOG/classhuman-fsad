import type { CommandLang, FileLang } from "./types.ts";

/** Each `lang` a file fence may carry, with its highlight.js grammar. `null` means plain text. */
const GRAMMARS: Readonly<Record<FileLang, string | null>> = {
  python: "python",
  typescript: "typescript",
  tsx: "typescript",
  javascript: "javascript",
  json: "json",
  yaml: "yaml",
  toml: "ini",
  css: "css",
  html: "xml",
  markdown: "markdown",
  dockerfile: "dockerfile",
  bash: "bash",
  bicep: null,
  text: null,
};

/** File name ending to `lang`. Anything else is `text`. */
const EXTENSIONS: ReadonlyMap<string, FileLang> = new Map<string, FileLang>([
  ["py", "python"],
  ["ts", "typescript"],
  ["mts", "typescript"],
  ["tsx", "tsx"],
  ["js", "javascript"],
  ["mjs", "javascript"],
  ["cjs", "javascript"],
  ["json", "json"],
  ["yaml", "yaml"],
  ["yml", "yaml"],
  ["toml", "toml"],
  ["css", "css"],
  ["html", "html"],
  ["md", "markdown"],
  ["sh", "bash"],
  ["bicep", "bicep"],
]);

const DOCKERFILE = /^Dockerfile(?:\..*)?$/;

/** True when `value` is one of the 14 file languages. */
export function isFileLang(value: string): value is FileLang {
  return Object.hasOwn(GRAMMARS, value);
}

/** True when `value` is a language a `cmd` fence may carry. */
export function isCommandLang(value: string): value is CommandLang {
  return value === "bash" || value === "python";
}

/** The `lang` a reference file's path must carry (validator rule V15). */
export function languageForPath(path: string): FileLang {
  const base = path.slice(path.lastIndexOf("/") + 1);
  if (DOCKERFILE.test(base)) return "dockerfile";
  const dot = base.lastIndexOf(".");
  const ending = dot > 0 ? base.slice(dot + 1) : "";
  return EXTENSIONS.get(ending) ?? "text";
}

/** The highlight.js grammar for a `lang`, or `null` for plain text. */
export function grammarFor(lang: FileLang | CommandLang): string | null {
  return GRAMMARS[lang];
}
