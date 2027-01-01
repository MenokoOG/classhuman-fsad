import { ContentError } from "./content-errors.ts";
import { rememberLine } from "./source-lines.ts";
import type { Inline, InlineLeaf, InlineText, LinkTarget, PageId } from "./types.ts";

const PUNCT = new Set("!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~");
const SPECIAL = new Set("\\`*[]");
const PAGE_IDS: readonly string[] = ["home", "laws", "setup", "exam-maps", "finder", "tested", "about"];
const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const HTTPS = /^https:\/\/[A-Za-z0-9\-._~/?#=&%+:@,;!]+$/;
const LESSON = new RegExp(`^lesson:(${SLUG})$`);
const FILE = new RegExp(`^file:(f-${SLUG}-[1-9][0-9]*)$`);
const PAGE = new RegExp(`^page:([a-z-]+)(?:#(${SLUG}))?$`);

interface Read<T> { readonly value: T; readonly next: number }

/** True when `value` is one of the 7 page ids. */
export function isPageId(value: string): value is PageId {
  return PAGE_IDS.includes(value);
}

/** Read a link target, or `null` when it has none of the 4 forms. */
export function parseLinkTarget(target: string): LinkTarget | null {
  if (HTTPS.test(target)) return { kind: "https", url: target };
  const lesson = LESSON.exec(target);
  if (lesson) return { kind: "lesson", lessonId: lesson[1] as string };
  const fileMatch = FILE.exec(target);
  if (fileMatch) return { kind: "file", fileId: fileMatch[1] as string };
  const page = PAGE.exec(target);
  const pageId = page?.[1] ?? "";
  return page && isPageId(pageId) ? { kind: "page", pageId, anchor: page[2] ?? null } : null;
}

/** Add a node, joining it to a text node right before it. */
function push<T extends Inline>(list: (T | InlineLeaf)[], node: T | InlineLeaf): void {
  const last = list.at(-1);
  if (node.kind === "text" && last?.kind === "text") list[list.length - 1] = { kind: "text", text: last.text + node.text };
  else list.push(node);
}

/**
 * Parse one line of prose into an inline tree: text, `\` escapes, code
 * spans, `**strong**`, `*em*` and `[links](target)`. Nothing nests, and a
 * lone `*`, backtick, `[`, `]` or `\` is an error. The line is remembered for
 * the tree it returns, so a later fault in it can name the line.
 *
 * @throws ContentError naming the file line and `field`.
 */
export function parseInline(file: string, line: number, field: string, text: string): InlineText {
  const fail = (detail: string): ContentError => new ContentError(file, line, field, detail);
  if (text === "") throw fail("the text is empty");

  /** One text run, escape or code span that starts at `at`. */
  function leaf(at: number): Read<InlineLeaf> {
    const char = text[at] as string;
    if (char === "\\") {
      const escaped = text[at + 1];
      if (escaped === undefined || !PUNCT.has(escaped)) throw fail("a lone \\ isn't allowed; write \\\\, or put it before a punctuation mark to escape that mark");
      return { value: { kind: "text", text: escaped }, next: at + 2 };
    }
    if (char === "`") {
      const mark = text[at + 1] === "`" ? "``" : "`";
      const close = text.indexOf(mark, at + mark.length);
      if (close === -1) throw fail("a lone ` isn't allowed; close the code span or write \\`");
      if (close === at + mark.length) throw fail("a code span can't be empty");
      return { value: { kind: "code", text: text.slice(at + mark.length, close) }, next: close + mark.length };
    }
    let end = at + 1;
    while (end < text.length && !SPECIAL.has(text[end] as string)) end += 1;
    return { value: { kind: "text", text: text.slice(at, end) }, next: end };
  }

  /** The leaves from `at` up to `closer`. `what` names the construct for messages. */
  function leaves(at: number, closer: string, what: string): Read<InlineLeaf[]> {
    const children: InlineLeaf[] = [];
    let position = at;
    while (!text.startsWith(closer, position)) {
      const char = text[position];
      if (char === undefined) throw fail(`${what} is never closed; close it with ${closer} or escape its opening mark`);
      if (char === "*" || char === "[" || char === "]") throw fail(`${what} holds text and code only; write a literal ${char} as \\${char}`);
      const read = leaf(position);
      push(children, read.value);
      position = read.next;
    }
    if (children.length === 0) throw fail(`${what} can't be empty`);
    return { value: children, next: position + closer.length };
  }

  const result: Inline[] = [];
  let position = 0;
  while (position < text.length) {
    const char = text[position] as string;
    if (char === "*") {
      const strong = text[position + 1] === "*";
      const read = strong ? leaves(position + 2, "**", "strong text") : leaves(position + 1, "*", "emphasis");
      result.push({ kind: strong ? "strong" : "em", children: read.value });
      position = read.next;
    } else if (char === "[") {
      const read = leaves(position + 1, "](", "link text");
      const close = text.indexOf(")", read.next);
      if (close === -1) throw fail("a link target is never closed; end it with )");
      const written = text.slice(read.next, close);
      const target = parseLinkTarget(written);
      if (!target) throw fail(`"${written}" isn't a link target; use https://, lesson:, file: or page:`);
      result.push({ kind: "link", target, children: read.value });
      position = close + 1;
    } else if (char === "]") {
      throw fail("a lone ] isn't allowed; write \\]");
    } else {
      const read = leaf(position);
      push(result, read.value);
      position = read.next;
    }
  }
  return rememberLine(result, line);
}
