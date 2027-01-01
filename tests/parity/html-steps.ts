import { blockOf, entry, sha256Hex } from "./html-blocks";
import { inlineAfterLabel, inlineOf } from "./html-inline";
import { attr, expectKids, kids, shapeOf, textOf } from "./html-tree";
import type { HtmlElement } from "./html-tree";
import type { ManifestStep } from "./manifest-types";

/** The blocks a step may hold, by shape. */
const ITEM_BLOCKS = ["p", "figure.file.cmdfig", "details.quiz", "div.note", "div.note.warn", "div.note.pause"];

/** One `ol.do > li` as a manifest step. Its box and the 2 labels around it are the site's, so they're left out. */
export function stepOf(item: HtmlElement, id: string): ManifestStep {
  const [title, ...rest] = kids(item);
  if (!title || shapeOf(title) !== "b.st") throw new Error(`step ${id} doesn't start with its title`);
  const items: string[] = [];
  let fix: string | null = null;
  for (const element of rest) {
    const shape = shapeOf(element);
    if (shape === "p.refnote") items.push(`file-ref:${attr(expectKids(element, "a")[0] as HtmlElement, "href").slice(1)}`);
    else if (shape === "p.sublab") items.push(`sub-label:${sha256Hex(textOf(element))}`);
    else if (shape === "div.chk-line") items.push(entry("check", [inlineAfterLabel(expectKids(element, "p")[0] as HtmlElement, ["Check."]).text]));
    else if (shape === "details.fix") {
      const [summary, text] = expectKids(element, "summary", "p");
      if (textOf(summary as HtmlElement) !== "If it fails" || fix !== null) throw new Error(`step ${id} needs exactly 1 "If it fails"`);
      fix = sha256Hex(inlineOf((text as HtmlElement).children));
    } else if (shape !== "label.step-done") {
      const block = ITEM_BLOCKS.includes(shape) ? blockOf(element) : null;
      if (block === null) throw new Error(`step ${id} holds <${shape}>, which isn't a step item`);
      items.push(block);
    }
  }
  if (fix === null) throw new Error(`step ${id} has no "If it fails"`);
  const text = textOf(title);
  return { id, title: text, breakIt: text === "Break it on purpose", items, fix };
}
