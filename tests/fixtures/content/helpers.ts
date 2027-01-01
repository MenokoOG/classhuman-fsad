import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import { ContentError } from "@/content/content-errors";
import { readSourceFile } from "@/content/source-file";
import type { SourceFile } from "@/content/types";

/** The path every inline test uses as its file name. */
export const FILE = "content/test.md";

/** Read a fixture from this folder as a `SourceFile`. Its `file` is the path from the repo root. */
export function readFixture(name: string): SourceFile {
  const text = readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");
  return readSourceFile(`tests/fixtures/content/${name}`, text);
}

/** Split test text into file lines, as `readSourceFile` does. */
export function linesOf(text: string): readonly string[] {
  return readSourceFile(FILE, text).lines;
}

/** Run `run` and return the `ContentError` it throws. Fails when it throws anything else or nothing. */
export function contentError(run: () => unknown): ContentError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ContentError);
    return error as ContentError;
  }
  throw new Error("expected a ContentError, and nothing was thrown");
}
