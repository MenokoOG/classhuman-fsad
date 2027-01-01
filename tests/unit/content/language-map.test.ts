import { describe, expect, it } from "vitest";
import { grammarFor, isCommandLang, isFileLang, languageForPath } from "@/content/language-map";
import type { FileLang } from "@/content/types";

describe("languageForPath", () => {
  it.each<[string, FileLang]>([
    ["server/app.py", "python"],
    ["src/a.ts", "typescript"],
    ["vitest.config.mts", "typescript"],
    ["web/src/App.tsx", "tsx"],
    ["a.js", "javascript"],
    ["scripts/run.mjs", "javascript"],
    ["x.cjs", "javascript"],
    ["package.json", "json"],
    ["compose.yaml", "yaml"],
    [".github/workflows/ci.yml", "yaml"],
    ["pyproject.toml", "toml"],
    ["web/src/app.css", "css"],
    ["web/index.html", "html"],
    ["README.md", "markdown"],
    ["Dockerfile", "dockerfile"],
    ["api/Dockerfile.dev", "dockerfile"],
    ["scripts/run.sh", "bash"],
    ["infra/main.bicep", "bicep"],
    [".gitignore", "text"],
    [".dockerignore", "text"],
    ["Makefile", "text"],
    ["notes.constructor", "text"],
    ["my.Dockerfile", "text"],
    ["a.PY", "text"],
  ])("%s is %s", (path, lang) => {
    expect(languageForPath(path)).toBe(lang);
  });
});

describe("grammarFor", () => {
  it("gives the highlight.js grammar for each of the 14 file languages", () => {
    const table: Record<FileLang, string | null> = {
      python: "python", typescript: "typescript", tsx: "typescript", javascript: "javascript", json: "json",
      yaml: "yaml", toml: "ini", css: "css", html: "xml", markdown: "markdown", dockerfile: "dockerfile",
      bash: "bash", bicep: null, text: null,
    };
    for (const [lang, grammar] of Object.entries(table)) expect(grammarFor(lang as FileLang)).toBe(grammar);
  });

  it("uses only the 11 registered grammars", () => {
    const registered = ["bash", "css", "dockerfile", "ini", "javascript", "json", "markdown", "python", "typescript", "xml", "yaml"];
    const langs: FileLang[] = ["python", "typescript", "tsx", "javascript", "json", "yaml", "toml", "css", "html", "markdown", "dockerfile", "bash", "bicep", "text"];
    const used = new Set(langs.map(grammarFor).filter((grammar) => grammar !== null));
    expect([...used].sort()).toEqual(registered);
  });
});

describe("language guards", () => {
  it("knows the file languages", () => {
    expect(isFileLang("toml")).toBe(true);
    expect(isFileLang("ini")).toBe(false);
    expect(isFileLang("constructor")).toBe(false);
  });

  it("knows the 2 command languages", () => {
    expect(isCommandLang("bash")).toBe(true);
    expect(isCommandLang("python")).toBe(true);
    expect(isCommandLang("sh")).toBe(false);
  });
});
