import { decodeReferences, HtmlReadError, tokenize } from "./html-tokens";

/** An element of the source page. Text children are already decoded, exactly once. */
export interface HtmlElement {
  readonly tag: string;
  readonly attrs: ReadonlyMap<string, string>;
  readonly children: readonly HtmlNode[];
  /** Where the start tag begins in the page text. */
  readonly at: number;
}
export type HtmlNode = HtmlElement | string;

export interface HtmlPage {
  /** A holder for the page's top nodes. Its tag is `#root`. */
  readonly root: HtmlElement;
  /** How often each character reference was decoded. */
  readonly references: ReadonlyMap<string, number>;
}

/** Elements that never have an end tag. */
const VOID = ["meta", "link", "input"];

interface Open { readonly tag: string; readonly attrs: Map<string, string>; readonly children: HtmlNode[]; readonly at: number }

/**
 * Read the source page into a tree. Every end tag must close the element that
 * is open, so a page that browsers would repair stops the run here. The
 * `link` tags' values aren't decoded: nothing reads them, and the font URL
 * holds a bare `&`.
 *
 * @throws HtmlReadError naming the line.
 */
export function parseHtml(html: string): HtmlPage {
  if (html.includes("\r")) throw new HtmlReadError(html, html.indexOf("\r"), "the page holds a CR");
  const references = new Map<string, number>();
  const root: Open = { tag: "#root", attrs: new Map(), children: [], at: 0 };
  const open: Open[] = [root];
  const decode = (text: string, at: number): string => {
    try {
      return decodeReferences(text, references);
    } catch (cause) {
      throw new HtmlReadError(html, at, cause instanceof Error ? cause.message : String(cause));
    }
  };
  for (const token of tokenize(html)) {
    const top = open.at(-1) as Open;
    if (token.kind === "text") {
      top.children.push(token.raw ? token.text : decode(token.text, token.at));
    } else if (token.kind === "open") {
      const attrs = new Map<string, string>();
      for (const [name, value] of token.attrs) {
        if (attrs.has(name)) throw new HtmlReadError(html, token.at, `<${token.name}> repeats the attribute ${name}`);
        attrs.set(name, token.name === "link" ? value : decode(value, token.at));
      }
      const element: Open = { tag: token.name, attrs, children: [], at: token.at };
      top.children.push(element);
      if (!token.selfClosing && !VOID.includes(token.name)) open.push(element);
    } else {
      if (top.tag !== token.name || open.length === 1) throw new HtmlReadError(html, token.at, `</${token.name}> doesn't close the open <${top.tag}>`);
      open.pop();
    }
  }
  if (open.length > 1) throw new HtmlReadError(html, (open.at(-1) as Open).at, `<${(open.at(-1) as Open).tag}> is never closed`);
  return { root, references };
}

/** The child elements, without the text between them. */
export function kids(element: HtmlElement): HtmlElement[] {
  return element.children.filter((child): child is HtmlElement => typeof child !== "string");
}

/** All the text below an element, in document order. */
export function textOf(element: HtmlElement): string {
  return element.children.map((child) => (typeof child === "string" ? child : textOf(child))).join("");
}

/** The element's classes, in the order written. */
export function classesOf(element: HtmlElement): string[] {
  return (element.attrs.get("class") ?? "").split(" ").filter((name) => name !== "");
}

/** `tag.class.class`, the form the readers match on and error messages show. */
export function shapeOf(element: HtmlElement): string {
  return [element.tag, ...classesOf(element)].join(".");
}

/** Every element below this one, in document order. */
export function below(element: HtmlElement): HtmlElement[] {
  return kids(element).flatMap((child) => [child, ...below(child)]);
}

/** The elements below `element` with this shape, in document order. */
export function findAll(element: HtmlElement, shape: string): HtmlElement[] {
  return below(element).filter((each) => shapeOf(each) === shape);
}

/**
 * The child elements, which must have exactly these shapes in this order.
 * A `*` matches any 1 element, and a last entry of `...` allows any number more.
 *
 * @throws Error naming the element and what it holds.
 */
export function expectKids(element: HtmlElement, ...shapes: string[]): HtmlElement[] {
  const found = kids(element);
  const open = shapes.at(-1) === "...";
  const wanted = open ? shapes.slice(0, -1) : shapes;
  const fits = (open ? found.length >= wanted.length : found.length === wanted.length) && wanted.every((shape, index) => shape === "*" || shapeOf(found[index] as HtmlElement) === shape);
  if (!fits) throw new Error(`<${shapeOf(element)}> holds ${found.map(shapeOf).join(", ") || "nothing"}; expected ${shapes.join(", ")}`);
  return found;
}

/** An attribute that must be there. */
export function attr(element: HtmlElement, name: string): string {
  const value = element.attrs.get(name);
  if (value === undefined) throw new Error(`<${shapeOf(element)}> has no ${name} attribute`);
  return value;
}
