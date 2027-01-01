import { below } from "./html-tree";
import type { HtmlElement } from "./html-tree";

/** The hero component adds this to every id, so the scene's ids can't clash with the page's. */
const PREFIX = "hero-";

/** An attribute value as the component writes it: ids, `url(#id)` values and `use` hrefs gain the prefix. */
function prefixed(tag: string, name: string, value: string): string {
  if (name === "id") return PREFIX + value;
  if (name === "href" && tag === "use" && value.startsWith("#")) return `#${PREFIX}${value.slice(1)}`;
  return value.replace(/^url\(#([A-Za-z0-9_-]+)\)$/, `url(#${PREFIX}$1)`);
}

/** Compare by code unit, so the order doesn't depend on a locale. */
const byName = (a: readonly [string, string], b: readonly [string, string]): number => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

/**
 * The hero scene's one hashed form, from the source page's `svg`: 1 line per
 * element in document order, its tag name and then its attributes sorted by
 * name, each ` name="value"`. Names are the SVG ones, as the page wrote them.
 */
export function heroTextFromSource(svg: HtmlElement): string {
  return [svg, ...below(svg)]
    .map((element) => element.tag + [...element.attrs].sort(byName).map(([name, value]) => ` ${name}="${prefixed(element.tag, name, value)}"`).join(""))
    .join("\n");
}
