import { attr, shapeOf } from "./html-tree";
import type { HtmlElement, HtmlNode } from "./html-tree";

/** The page's own anchors and the targets content files write for them. */
const ANCHORS: Readonly<Record<string, string>> = {
  "#top": "page:home",
  "#path": "page:home#path",
  "#exam": "page:exam-maps",
  "#find": "page:finder",
  "#tested": "page:tested",
  "#license": "page:about",
};

/**
 * A source `href` as the target content files write.
 *
 * @throws Error on a link that is neither `https://` nor one of the page's own anchors.
 */
export function targetOf(href: string): string {
  if (href.startsWith("https://")) return href;
  if (href.startsWith("#lesson-")) return `lesson:${href.slice("#lesson-".length)}`;
  if (href.startsWith("#f-")) return `file:${href.slice(1)}`;
  if (href.startsWith("#exam-")) return `page:exam-maps${href}`;
  const target = ANCHORS[href];
  if (target === undefined) throw new Error(`the link target ${JSON.stringify(href)} is none the course knows`);
  return target;
}

const escapeText = (text: string): string => text.replace(/[*`[\]\\]/g, "\\$&");

function codeSpan(element: HtmlElement): string {
  if (element.children.length === 0 || element.children.some((child) => typeof child !== "string")) throw new Error("a <code> span holds text and nothing else, and it can't be empty");
  const code = element.children.join("");
  const mark = code.includes("`") ? "``" : "`";
  return mark + code + mark;
}

/** Text and code spans: all that bold, emphasis and a link may hold. */
function leaves(element: HtmlElement): string {
  return element.children
    .map((child) => {
      if (typeof child === "string") return escapeText(child);
      if (child.tag !== "code") throw new Error(`<${shapeOf(element)}> holds <${shapeOf(child)}>; only text and code may sit in it`);
      return codeSpan(child);
    })
    .join("");
}

/**
 * A run of inline nodes as content files write prose: text with 5 escapes,
 * code in backticks, `**bold**`, `*emphasis*` and `[text](target)`.
 *
 * @throws Error on any other element.
 */
export function inlineOf(nodes: readonly HtmlNode[]): string {
  return nodes
    .map((node) => {
      if (typeof node === "string") return escapeText(node);
      if (node.tag === "code") return codeSpan(node);
      if (node.tag === "b" || node.tag === "strong") return `**${leaves(node)}**`;
      if (node.tag === "em") return `*${leaves(node)}*`;
      if (node.tag === "a") return `[${leaves(node)}](${targetOf(attr(node, "href"))})`;
      throw new Error(`<${shapeOf(node)}> isn't an inline element`);
    })
    .join("");
}

/**
 * The prose after a bold label and the 1 space that follows it, as in
 * `<b>Check.</b> It prints...`. The label is text the site's components write.
 *
 * @param labels the labels the element may start with.
 * @throws Error when the element doesn't start with one of them and a space.
 */
export function inlineAfterLabel(element: HtmlElement, labels: readonly string[]): { readonly label: string; readonly text: string } {
  const [first, second, ...rest] = element.children;
  const label = first !== undefined && typeof first !== "string" && first.tag === "b" ? first.children.join("") : "";
  if (!labels.includes(label) || typeof second !== "string" || !second.startsWith(" ")) {
    throw new Error(`<${shapeOf(element)}> must start with a bold label (${labels.join(" or ")}) and a space`);
  }
  return { label, text: inlineOf([second.slice(1), ...rest]) };
}
