import { ContentError } from "./content-errors.ts";
import { isCommandLang } from "./language-map.ts";
import { readFence } from "./source-file.ts";
import type { CommandBlock, DiagramBlock } from "./types.ts";

/** The parsed text after a fence's backticks or a container's colons. */
export interface FenceInfo {
  readonly kind: string;
  readonly attrs: ReadonlyMap<string, string>;
  readonly flags: ReadonlySet<string>;
}

/** Which attributes and flags one kind of fence or container takes. */
export interface InfoRule {
  readonly required?: readonly string[];
  readonly optional?: readonly string[];
  readonly flags?: readonly string[];
}

/** One fence, read and checked. Lines are 1-based file lines. */
export interface Fence extends FenceInfo {
  readonly line: number;
  readonly end: number;
  readonly code: string;
}

const KIND = /^[a-z]+/;
const ATTR = / ([a-z]+)(?:="([^"]*)")?(?= |$)/y;
/** Any code point outside U+0020 to U+007E and the newline. */
const NON_ASCII = /[^\x20-\x7E\n]/;

/**
 * Parse an info string such as `cmd lang="bash" nonascii`: a kind, then
 * `name="value"` pairs and bare flags, each after exactly 1 space.
 *
 * @throws ContentError when the text has any other shape or repeats a name.
 */
export function parseFenceInfo(file: string, line: number, info: string): FenceInfo {
  const kind = KIND.exec(info)?.[0] ?? "";
  const bad = new ContentError(file, line, kind || "fence", `cannot read "${info}": expected a kind, then name="value" pairs and flags with 1 space between`);
  if (kind === "") throw bad;
  const attrs = new Map<string, string>();
  const flags = new Set<string>();
  let position = kind.length;
  while (position < info.length) {
    ATTR.lastIndex = position;
    const match = ATTR.exec(info);
    if (!match) throw bad;
    position = ATTR.lastIndex;
    const name = match[1] as string;
    if (attrs.has(name) || flags.has(name)) throw new ContentError(file, line, kind, `"${name}" is written twice`);
    if (match[2] === undefined) flags.add(name);
    else attrs.set(name, match[2]);
  }
  return { kind, attrs, flags };
}

/** @throws ContentError when `info` lacks a required attribute or holds one the rule doesn't list. */
export function expectInfoKeys(file: string, line: number, info: FenceInfo, rule: InfoRule): void {
  const fail = (detail: string): ContentError => new ContentError(file, line, info.kind, detail);
  const required = rule.required ?? [];
  const allowed = [...required, ...(rule.optional ?? [])];
  for (const name of required) {
    if (!info.attrs.has(name)) throw fail(`the "${name}" attribute is missing`);
  }
  for (const name of info.attrs.keys()) {
    if (!allowed.includes(name)) throw fail(`unknown attribute "${name}"`);
  }
  for (const name of info.flags) {
    if (!(rule.flags ?? []).includes(name)) throw fail(`unknown flag "${name}"`);
  }
}

/**
 * Read the fence that opens on file line `at`, with its info parsed. The code
 * is kept byte for byte.
 *
 * @throws ContentError when the fence is unclosed or empty, when it holds a backtick run as long as its own, or when its `nonascii` flag doesn't match its code.
 */
export function parseFence(file: string, lines: readonly string[], at: number): Fence {
  const raw = readFence(file, lines, at);
  const info = parseFenceInfo(file, at, raw.info);
  if (raw.code === "") throw new ContentError(file, at, info.kind, "a fence can't be empty");
  const needsFlag = NON_ASCII.test(raw.code);
  if (needsFlag && !info.flags.has("nonascii")) {
    throw new ContentError(file, at, info.kind, "the code holds a character outside printable ASCII (U+0020 to U+007E; a tab counts); add the nonascii flag");
  }
  if (!needsFlag && info.flags.has("nonascii")) {
    throw new ContentError(file, at, info.kind, "the code is all printable ASCII (U+0020 to U+007E); remove the nonascii flag");
  }
  return { ...info, line: at, end: raw.end, code: raw.code };
}

/** A `cmd` fence as a block. @throws ContentError on a missing or unknown `lang`, or any other attribute. */
export function commandBlock(file: string, fence: Fence): CommandBlock {
  expectInfoKeys(file, fence.line, fence, { required: ["lang"], flags: ["nonascii"] });
  const lang = fence.attrs.get("lang") as string;
  if (!isCommandLang(lang)) throw new ContentError(file, fence.line, "cmd", `lang must be "bash" or "python", got "${lang}"`);
  return { kind: "command", lang, code: fence.code, line: fence.line };
}

/** A `layout` or `flow` fence as a block. A layout needs a title; a flow may have one. */
export function diagramBlock(file: string, fence: Fence, variant: "layout" | "flow"): DiagramBlock {
  expectInfoKeys(file, fence.line, fence, variant === "layout" ? { required: ["title"], flags: ["nonascii"] } : { optional: ["title"], flags: ["nonascii"] });
  return { kind: "diagram", variant, title: fence.attrs.get("title") ?? null, code: fence.code, line: fence.line };
}
