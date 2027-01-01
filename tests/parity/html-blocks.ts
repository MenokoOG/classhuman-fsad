import { createHash } from "node:crypto";
import { inlineAfterLabel, inlineOf } from "./html-inline";
import { attr, classesOf, expectKids, kids, shapeOf, textOf } from "./html-tree";
import type { HtmlElement } from "./html-tree";

/** SHA-256 of the text's UTF-8 bytes, in hex. */
export function sha256Hex(text: string): string {
  return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
}

/** The hash of some parts, 1 per line. */
export function hashLines(parts: readonly string[]): string {
  if (parts.some((part) => part.includes("\n"))) throw new Error("a hashed part holds a newline");
  return sha256Hex(parts.join("\n"));
}

/** An entry: the kind, then the hash of the kind and the parts. */
export const entry = (kind: string, parts: readonly string[]): string => `${kind}:${hashLines([kind, ...parts])}`;

/** The code inside a `pre`, or inside the 1 `pre` of a figure: the text of `pre > code`, as decoded. */
export function codeOf(holder: HtmlElement): string {
  const pre = holder.tag === "pre" ? holder : kids(holder).find((child) => child.tag === "pre");
  if (!pre) throw new Error(`<${shapeOf(holder)}> holds no pre`);
  const [code] = expectKids(pre, "*");
  if (code?.tag !== "code" || code.children.length !== 1 || typeof code.children[0] !== "string") throw new Error("a pre holds 1 code element, and that holds text only");
  return code.children[0];
}

/** A command figure's 2 parts: the language its caption names, and the hash of its code. */
function commandParts(figure: HtmlElement): string[] {
  const [caption] = expectKids(figure, "figcaption", "pre");
  const [lang] = expectKids(caption as HtmlElement, "code", "span", "button.copy");
  return [textOf(lang as HtmlElement), sha256Hex(codeOf(figure))];
}

function note(element: HtmlElement): string {
  const variant = classesOf(element)[1] ?? "plain";
  const [title, text, command] = kids(element);
  if (!title || title.tag !== "b" || !text || text.tag !== "p" || kids(element).length > 3) throw new Error("a note holds a bold title, 1 paragraph and at most 1 command");
  return entry("note", [variant, textOf(title), inlineOf(text.children), command ? `command:${commandParts(command).join(":")}` : ""]);
}

function reveal(element: HtmlElement): string {
  const [summary, answer] = expectKids(element, "summary", "p");
  const question = inlineAfterLabel(summary as HtmlElement, ["Self-check:", "Try first:"]);
  return entry("reveal", [question.label === "Self-check:" ? "self-check" : "try-first", question.text, inlineOf((answer as HtmlElement).children)]);
}

function table(wrap: HtmlElement): string {
  const [head, body] = expectKids(expectKids(wrap, "table.stack")[0] as HtmlElement, "thead", "tbody");
  const cells = kids(expectKids(head as HtmlElement, "tr")[0] as HtmlElement).map((cell) => inlineOf(cell.children));
  const rows = kids(body as HtmlElement).flatMap((row) => {
    if (shapeOf(row) === "tr.dom") return ["group", inlineOf((expectKids(row, "td")[0] as HtmlElement).children)];
    return ["row", ...kids(row).map((cell) => inlineOf(cell.children))];
  });
  return entry("table", [String(cells.length), ...cells, ...rows]);
}

function weightsRow(row: HtmlElement): string[] {
  const [label, bar, value] = expectKids(row, "b", "i", "span");
  const width = /^width:(\d+)%$/.exec(attr(bar as HtmlElement, "style"));
  if (!width) throw new Error("a weights bar's style must be width:N%");
  return [textOf(label as HtmlElement), String(Number(width[1])), textOf(value as HtmlElement)];
}

/** A docs item's 2 parts: its link, then the plain text after it, which may be empty. */
function docsItem(item: HtmlElement): string[] {
  const [link, ...after] = item.children;
  if (link === undefined || typeof link === "string" || link.tag !== "a" || after.some((node) => typeof node !== "string")) throw new Error("a docs item is 1 link, then plain text at most");
  return [inlineOf([link]), after.join("")];
}

/** The entry for 1 element, or `null` when its shape is none this reader knows. */
export function blockOf(element: HtmlElement): string | null {
  const rows = (): HtmlElement[] => kids(element);
  switch (shapeOf(element)) {
    case "p":
      return entry("paragraph", [inlineOf(element.children)]);
    case "p.small":
      return entry("small", [inlineOf(element.children)]);
    case "blockquote":
      return entry("quote", [inlineOf(element.children)]);
    case "h2":
    case "h3":
    case "h3.exh":
      return entry("heading", [textOf(element), element.attrs.get("id") ?? ""]);
    case "ul":
    case "ol":
      return entry("list", [element.tag === "ol" ? "ordered" : "unordered", ...rows().map((item) => inlineOf(item.children))]);
    case "ul.docs":
      return entry("docs", rows().flatMap(docsItem));
    case "dl.facts":
      return entry("facts", rows().flatMap((row) => expectKids(row, "dt", "dd").map((part, index) => (index === 0 ? textOf(part) : inlineOf(part.children)))));
    case "div.tablewrap":
      return table(element);
    case "div.note":
    case "div.note.warn":
    case "div.note.pause":
      return note(element);
    case "div.weights":
      return entry("weights", rows().flatMap(weightsRow));
    case "details.quiz":
      return reveal(element);
    case "figure.file.cmdfig":
      return entry("command", commandParts(element));
    case "pre.cmd.flow":
      return entry("diagram", ["flow", "", sha256Hex(codeOf(element))]);
    default:
      return null;
  }
}

/**
 * Sibling elements as manifest entries, in order. A `p.small.cap` is the title
 * of the diagram right after it, so the 2 make 1 entry.
 *
 * @throws Error naming the first element whose shape is unknown.
 */
export function blockEntries(elements: readonly HtmlElement[]): string[] {
  const entries: string[] = [];
  for (let index = 0; index < elements.length; index += 1) {
    const element = elements[index] as HtmlElement;
    if (shapeOf(element) === "p.small.cap") {
      const diagram = elements[index + 1];
      const variant = diagram ? /^pre\.cmd\.(layout|flow)$/.exec(shapeOf(diagram))?.[1] : undefined;
      if (!diagram || !variant) throw new Error("a diagram title (p.small.cap) must sit right before a layout or flow diagram");
      entries.push(entry("diagram", [variant, textOf(element), sha256Hex(codeOf(diagram))]));
      index += 1;
      continue;
    }
    const block = blockOf(element);
    if (block === null) throw new Error(`<${shapeOf(element)}> isn't a block this reader knows`);
    entries.push(block);
  }
  return entries;
}
