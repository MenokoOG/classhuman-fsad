import { describe, expect, it } from "vitest";
import { assertOnlyClassedSpans, highlightCode } from "@/content/highlight-code";
import { loadCourse } from "@/content/load-course";
import type { CommandBlock } from "@/content/types";
import { courseLessons, placedBlocks } from "@/content/walk-course";

const course = loadCourse();
const files = courseLessons(course).flatMap((lesson) => lesson.files);
const commands = placedBlocks(course).flatMap((placed) => (placed.block.kind === "command" ? [{ where: `${placed.file}:${placed.block.line}`, block: placed.block as CommandBlock }] : []));

/** The 5 escapes highlight.js writes, undone. `&amp;` goes last, so a written `&lt;` in code stays one. */
function textOf(html: string): string {
  return html
    .replace(/<\/?span[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}

describe("highlighting the real course", () => {
  it("highlights all 247 reference files, and each result passes the tag guard and still holds the code", () => {
    expect(files).toHaveLength(247);
    for (const file of files) {
      const html = highlightCode(file.code, file.lang);
      expect(() => assertOnlyClassedSpans(html), file.id).not.toThrow();
      expect(textOf(html), file.id).toBe(file.code);
    }
  });

  it("highlights all 364 commands the same way", () => {
    expect(commands).toHaveLength(364);
    for (const { where, block } of commands) {
      const html = highlightCode(block.code, block.lang);
      expect(() => assertOnlyClassedSpans(html), where).not.toThrow();
      expect(textOf(html), where).toBe(block.code);
    }
  });

  it("uses a grammar for every language but bicep and text, which come back escaped and plain", () => {
    const byLang = new Map<string, number>();
    for (const file of files) byLang.set(file.lang, (byLang.get(file.lang) ?? 0) + 1);
    expect(Object.fromEntries(byLang)).toEqual({ python: 169, typescript: 41, json: 10, yaml: 6, markdown: 4, text: 4, javascript: 3, tsx: 3, dockerfile: 2, toml: 2, css: 1, html: 1, bicep: 1 });
    for (const file of files.filter((each) => each.lang === "bicep" || each.lang === "text")) {
      expect(highlightCode(file.code, file.lang), file.id).not.toContain("<span");
    }
    const marked = files.filter((file) => file.lang !== "bicep" && file.lang !== "text" && highlightCode(file.code, file.lang).includes("<span"));
    expect(new Set(marked.map((file) => file.lang)).size).toBe(11);
  });

  it("splits the commands into 322 bash and 42 python", () => {
    expect(commands.filter((command) => command.block.lang === "bash")).toHaveLength(322);
    expect(commands.filter((command) => command.block.lang === "python")).toHaveLength(42);
  });
});
