import { resolveLink } from "@/content/resolve-link";
import type { Block, CommandBlock, InlineLeaf, InlineText, NoteBlock, RevealBlock, Step, StepItem } from "@/content/types";

/**
 * One thing a page shows, as plain strings: what it is, then its words and
 * code. Prose keeps its code spans, bold, emphasis and link targets, so a
 * dropped word, a lost code span and a link to the wrong place all show.
 */
export type Shown = readonly string[];

/** A link's address with the slash a folder path may end in left out. An outside link is kept as written. */
const address = (href: string): string => (href.startsWith("https://") ? href : href.replace(/\/(?=#|$)/, ""));

const leafWords = (leaf: InlineLeaf): string => (leaf.kind === "code" ? `<c>${leaf.text}</c>` : leaf.text);

/** The words of an inline tree, as the content files hold them. */
export function contentWords(text: InlineText, lessonId?: string): string {
  return text
    .map((node) => {
      if (node.kind === "strong") return `<b>${node.children.map(leafWords).join("")}</b>`;
      if (node.kind === "em") return `<i>${node.children.map(leafWords).join("")}</i>`;
      if (node.kind === "link") return `<a ${address(resolveLink(node.target, lessonId))}>${node.children.map(leafWords).join("")}</a>`;
      return leafWords(node);
    })
    .join("");
}

/** The words of a rendered element, in the same form. Anything but text, code, bold, emphasis and a link stops the test. */
export function pageWords(element: Element): string {
  return [...element.childNodes]
    .map((node) => {
      if (node.nodeType === 3) return node.textContent ?? "";
      const child = node as Element;
      const tag = child.tagName.toLowerCase();
      if (tag === "code") return `<c>${child.textContent}</c>`;
      if (tag === "strong") return `<b>${pageWords(child)}</b>`;
      if (tag === "em") return `<i>${pageWords(child)}</i>`;
      if (tag === "a") return `<a ${address(child.getAttribute("href") ?? "")}>${pageWords(child)}</a>`;
      throw new Error(`a <${tag}> sits in prose, and no inline node renders as one`);
    })
    .join("");
}

const REVEAL_LABEL: Readonly<Record<RevealBlock["variant"], string>> = { "self-check": "Self-check:", "try-first": "Try first:" };
const command = (block: CommandBlock): Shown => ["command", block.lang, block.code];
const note = (block: NoteBlock, lessonId?: string): Shown[] => [["note", block.title, contentWords(block.text, lessonId)], ...(block.command ? [command(block.command)] : [])];
const reveal = (block: RevealBlock, lessonId?: string): Shown => ["reveal", `<b>${REVEAL_LABEL[block.variant]}</b> ${contentWords(block.question, lessonId)}`, contentWords(block.answer, lessonId)];

/** What a step's item should show. `labels` gives each reference file's caption by id. */
function stepItemShown(item: StepItem, lessonId: string | undefined, labels: ReadonlyMap<string, string>): Shown[] {
  switch (item.kind) {
    case "paragraph":
      return [["paragraph", contentWords(item.text, lessonId)]];
    case "command":
      return [command(item)];
    case "reveal":
      return [reveal(item, lessonId)];
    case "note":
      return note(item, lessonId);
    case "sub-label":
      return [["sub-label", `<b>${item.text}</b>`]];
    case "check":
      return [["check", `<b>Check.</b> ${contentWords(item.text, lessonId)}`]];
    case "file-ref":
      return [["file-ref", `Reference file: <a ${address(resolveLink({ kind: "file", fileId: item.fileId }, lessonId))}><c>${labels.get(item.fileId)}</c></a>`]];
  }
}

const stepShown = (step: Step, lessonId: string | undefined, labels: ReadonlyMap<string, string>): Shown[] => [
  ["step", step.id, step.title],
  ...step.items.flatMap((item) => stepItemShown(item, lessonId, labels)),
  ["fix", "If it fails", contentWords(step.fix, lessonId)],
];

/** What a list of blocks should show, in order, read from the content alone. */
export function contentShown(blocks: readonly Block[], lessonId?: string, labels: ReadonlyMap<string, string> = new Map()): Shown[] {
  return blocks.flatMap((block): Shown[] => {
    switch (block.kind) {
      case "paragraph":
      case "small":
      case "quote":
        return [[block.kind, contentWords(block.text, lessonId)]];
      case "heading":
        return [["heading", block.text, block.anchor ?? ""]];
      case "list":
        return block.items.map((item) => [block.ordered ? "numbered item" : "item", contentWords(item, lessonId)]);
      case "command":
        return [command(block)];
      case "docs":
        return block.items.map((item) => ["doc", `${contentWords([item.link])}${item.after}`]);
      case "table":
        return [
          ...block.head.map((cell) => ["head", contentWords(cell, lessonId)]),
          ...block.rows.flatMap((row) => (row.kind === "group" ? [["group", contentWords(row.text, lessonId)]] : row.cells.map((cell) => ["cell", contentWords(cell, lessonId)]))),
        ];
      case "note":
        return note(block, lessonId);
      case "facts":
        return block.rows.map((row) => ["fact", row.term, contentWords(row.text, lessonId)]);
      case "reveal":
        return [reveal(block, lessonId)];
      case "diagram":
        return [["diagram", block.title ?? "", block.code]];
      case "criteria":
        return block.items.map((item) => ["criterion", `box-${item.id}`, contentWords(item.text, lessonId)]);
      case "weights":
        return block.rows.map((row) => ["weight", row.label, row.value]);
      case "steps":
        return block.steps.flatMap((step) => stepShown(step, lessonId, labels));
    }
  });
}

/** The one element a selector finds under `root`, or a stopped test. */
function only(root: Element, selector: string): Element {
  const found = root.querySelectorAll(`:scope > ${selector}`);
  if (found.length !== 1) throw new Error(`<${root.tagName.toLowerCase()} class="${root.className}"> holds ${found.length} of "${selector}", and 1 is expected`);
  return found[0] as Element;
}

const text = (element: Element | null): string => element?.textContent ?? "";
const codeOf = (figure: Element): string => text(only(only(figure, "pre"), "code"));
const rows = (element: Element, read: (row: Element) => Shown): Shown[] => [...element.children].map(read);

/** What one rendered element shows. An element no block renders as stops the test, so nothing on the page goes unread. */
function elementShown(element: Element): Shown[] {
  const tag = element.tagName.toLowerCase();
  const is = (name: string): boolean => element.classList.contains(name);
  if (tag === "p" && element.classList.length === 0) return [["paragraph", pageWords(element)]];
  if (tag === "p" && (is("small") || is("sub-label") || is("file-ref"))) return [[element.className, pageWords(element)]];
  if ((tag === "h2" || tag === "h3") && is("block-heading")) return [["heading", text(element), element.id]];
  if ((tag === "ul" || tag === "ol") && is("block-items")) return rows(element, (item) => [tag === "ol" ? "numbered item" : "item", pageWords(item)]);
  if (tag === "blockquote") return [["quote", pageWords(only(element, "p"))]];
  if (tag === "figure" && is("command")) return [["command", text(only(only(element, "figcaption"), "code")), codeOf(element)]];
  if (tag === "figure" && is("diagram")) return [["diagram", text(element.querySelector(":scope > figcaption")), codeOf(element)]];
  if (tag === "ul" && is("docs")) return rows(element, (item) => ["doc", pageWords(item)]);
  if (tag === "ul" && is("weights")) return rows(element, (row) => ["weight", text(only(row, ".weight-label")), text(only(row, ".weight-value"))]);
  if (tag === "ul" && is("criteria")) return rows(element, (row) => ["criterion", only(only(row, "label"), "input").id, pageWords(only(only(row, "label"), "span"))]);
  if (tag === "dl" && is("facts")) return rows(element, (row) => ["fact", text(only(row, "dt")), pageWords(only(row, "dd"))]);
  if (tag === "div" && is("check-line")) return [["check", pageWords(only(element, "p"))]];
  if (tag === "div" && is("note")) return [["note", text(only(element, ".note-title")), pageWords(only(element, "p"))], ...[...element.querySelectorAll(":scope > figure")].flatMap(elementShown)];
  if (tag === "details" && is("reveal")) return [["reveal", pageWords(only(element, "summary")), pageWords(only(element, "p"))]];
  if (tag === "details" && is("fix")) return [["fix", text(only(element, "summary")), pageWords(only(element, "p"))]];
  if (tag === "table") {
    const head = [...only(only(element, "thead"), "tr").children].map((cell): Shown => ["head", pageWords(cell)]);
    const body = [...only(element, "tbody").children].flatMap((row) => [...row.children].map((cell): Shown => [row.classList.contains("group") ? "group" : "cell", pageWords(cell)]));
    return [...head, ...body];
  }
  if (tag === "ol" && is("step-list")) {
    return [...element.children].flatMap((step) => [
      ["step", step.id, text(only(step, "h3"))],
      ...[...step.children].filter((child) => !child.matches("h3, label.step-box")).flatMap(elementShown),
    ]);
  }
  throw new Error(`the page holds a <${tag} class="${element.className}"> that no block renders as`);
}

/** What the elements inside `container` show, in page order. */
export function pageShown(container: Element): Shown[] {
  return [...container.children].flatMap(elementShown);
}
