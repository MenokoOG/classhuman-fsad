import { ContentError } from "./content-errors.ts";
import { parseInline } from "./parse-inline.ts";
import type { InlineText, SourceFile } from "./types.ts";

export interface HeaderField { readonly value: string; readonly line: number }

/** A file's header: each key with its value and file line, and the 1-based line where the body starts. */
export interface ContentHeader {
  readonly file: string;
  readonly fields: ReadonlyMap<string, HeaderField>;
  readonly bodyLine: number;
}

/** The checked value types a header value can have. `text` is anything. */
export type HeaderType = "text" | "slug" | "int" | "semver";

const EDGE = "---";
const PAIR = /^([A-Za-z][A-Za-z0-9]*): (.*)$/;
const PATTERNS: Readonly<Record<HeaderType, RegExp>> = {
  text: /^.+$/,
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  int: /^[1-9][0-9]*$/,
  semver: /^\d+\.\d+\.\d+$/,
};

/**
 * Read the header between the `---` on line 1 and the next `---` line: one
 * `key: value` pair per line, the value used as is. No body text is sliced
 * off, so `bodyLine` and every later error count in file lines.
 *
 * @throws ContentError on a missing edge line, a line that isn't a pair, a repeated key or an empty value.
 */
export function parseContentHeader(source: SourceFile): ContentHeader {
  const { file, lines } = source;
  if (lines[0] !== EDGE) throw new ContentError(file, 1, "header", `line 1 must be "${EDGE}"`);
  const end = lines.indexOf(EDGE, 1);
  if (end === -1) throw new ContentError(file, 1, "header", `the header is never closed; end it with a "${EDGE}" line`);
  const fields = new Map<string, HeaderField>();
  for (let line = 2; line <= end; line += 1) {
    const match = PAIR.exec(lines[line - 1] as string);
    if (!match) throw new ContentError(file, line, "header", `expected "key: value", got "${lines[line - 1]}"`);
    const key = match[1] as string;
    const value = match[2] as string;
    if (fields.has(key)) throw new ContentError(file, line, key, "this key is written twice");
    if (value === "") throw new ContentError(file, line, key, "the value is empty");
    fields.set(key, { value, line });
  }
  return { file, fields, bodyLine: end + 2 };
}

/** @throws ContentError on a key outside both lists, or a required key that's missing. */
export function expectHeaderKeys(header: ContentHeader, required: readonly string[], optional: readonly string[] = []): void {
  for (const [key, field] of header.fields) {
    if (!required.includes(key) && !optional.includes(key)) throw new ContentError(header.file, field.line, key, "unknown key");
  }
  for (const key of required) {
    if (!header.fields.has(key)) throw new ContentError(header.file, 0, key, "this required key is missing");
  }
}

/** A required value, checked against its type. @throws ContentError when it's missing or has the wrong shape. */
export function headerValue(header: ContentHeader, key: string, type: HeaderType = "text"): string {
  const field = header.fields.get(key);
  if (!field) throw new ContentError(header.file, 0, key, "this required key is missing");
  if (!PATTERNS[type].test(field.value)) throw new ContentError(header.file, field.line, key, `expected ${type === "int" ? "a whole number from 1 up" : `a ${type}`}, got "${field.value}"`);
  return field.value;
}

/** A required whole number from 1 up. */
export function headerInt(header: ContentHeader, key: string): number {
  return Number(headerValue(header, key, "int"));
}

/** An optional text value, or `null` when the key is left out. */
export function headerOptional(header: ContentHeader, key: string): string | null {
  return header.fields.get(key)?.value ?? null;
}

/** A flag: `true` when the key is there. @throws ContentError when its value isn't the literal `true`. */
export function headerFlag(header: ContentHeader, key: string): boolean {
  const field = header.fields.get(key);
  if (field && field.value !== "true") throw new ContentError(header.file, field.line, key, 'a flag is written "true"; leave the key out for false');
  return field !== undefined;
}

/** A required value parsed as inline text, with errors on the key's own line. */
export function headerInline(header: ContentHeader, key: string): InlineText {
  const value = headerValue(header, key);
  return parseInline(header.file, (header.fields.get(key) as HeaderField).line, key, value);
}
