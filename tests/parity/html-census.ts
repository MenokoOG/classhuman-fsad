import { attr, below, expectKids, kids, shapeOf, textOf } from "./html-tree";
import type { HtmlElement } from "./html-tree";
import type { ManifestTotals } from "./manifest-types";

/**
 * The course's totals, by counting elements over the whole body. It doesn't
 * go through the block reader, so a block that reader skipped would show
 * here as a count that is off.
 *
 * @param drawn the elements whose links the site's components draw: the nav strip and the hero's 2 buttons.
 *   A stage card's start link is drawn by a component too. It has a class of its own, so it's never counted.
 */
export function census(body: HtmlElement, drawn: readonly HtmlElement[], stages: number, lessons: number): ManifestTotals {
  const all = below(body);
  const count = (shape: string): number => all.filter((element) => shapeOf(element) === shape).length;
  const under = (shape: string): HtmlElement[] => all.filter((element) => shapeOf(element) === shape).flatMap(kids);
  const skipped = new Set(drawn.flatMap(below));
  const hrefs = all.filter((element) => shapeOf(element) === "a" && !skipped.has(element)).map((link) => attr(link, "href"));
  return {
    stages,
    lessons,
    steps: under("ol.do").length,
    breakSteps: all.filter((element) => shapeOf(element) === "b.st" && textOf(element) === "Break it on purpose").length,
    criteria: under("div.crit").length,
    reveals: count("details.quiz"),
    files: count("figure.file"),
    notTested: under("dl.facts").filter((row) => textOf(expectKids(row, "dt", "dd")[0] as HtmlElement) === "Not tested").length,
    commands: count("figure.file.cmdfig"),
    httpsLinks: hrefs.filter((href) => href.startsWith("https://")).length,
    courseLinks: hrefs.filter((href) => href.startsWith("#") && !href.startsWith("#f-")).length,
    fileRefs: hrefs.filter((href) => href.startsWith("#f-")).length,
  };
}
