import { blockEntries, codeOf, hashLines, sha256Hex } from "./html-blocks";
import { inlineOf, targetOf } from "./html-inline";
import { stepOf } from "./html-steps";
import { attr, below, classesOf, expectKids, findAll, kids, shapeOf, textOf } from "./html-tree";
import type { HtmlElement } from "./html-tree";
import type { ManifestFile, ManifestLesson } from "./manifest-types";

/** What the rest of the page says about a lesson: the stage it's listed under, its place there, and its 3 other names. */
export interface LessonFacts {
  readonly key: string;
  readonly stageId: string;
  readonly stageRepo: string;
  readonly order: number;
  readonly short: string;
  /** The text of the lesson's link in the nav strip. */
  readonly navText: string;
  /** The finder's name for the lesson, when it has one. */
  readonly finderLabel: string | undefined;
}

const APPEND = /^(\S+) \(add at the end\)$/;

/** Every link target below an element, in document order. */
export function linksIn(element: HtmlElement): string[] {
  return findAll(element, "a").map((link) => targetOf(attr(link, "href")));
}

function fileOf(figure: HtmlElement, stageRepo: string): ManifestFile {
  const [caption] = expectKids(figure, "figcaption", "pre");
  const shown = textOf(expectKids(caption as HtmlElement, "code", "span", "button.copy")[0] as HtmlElement);
  const append = APPEND.exec(shown);
  const path = append ? (append[1] as string) : shown;
  const code = codeOf(figure);
  return {
    id: attr(figure, "id"),
    repo: path.startsWith("rookery-ts/") ? "rookery-ts" : stageRepo,
    path,
    label: append ? shown : null,
    append: append !== null,
    bytes: Buffer.byteLength(code, "utf8"),
    sha256: sha256Hex(code),
  };
}

/**
 * One `section.lesson` as its manifest entry. The lesson's box, its box count
 * and the heading above the reference files are the site's, so they're left out.
 *
 * @throws Error naming the lesson when its markup has another shape.
 */
export function lessonOf(section: HtmlElement, facts: LessonFacts): ManifestLesson {
  try {
    const [head, columns, ...after] = expectKids(expectKids(section, "div.wrap")[0] as HtmlElement, "header.lh", "div.cols", "...");
    const [dot, names] = expectKids(head as HtmlElement, "*", "div", "label.done");
    const [tag, title] = expectKids(names as HtmlElement, "p.tag", "h2", "p.small.cnt");
    const [teach, aside] = expectKids(columns as HtmlElement, "div.teach", "aside.steps");
    const [lede, ...teachBlocks] = kids(teach as HtmlElement);
    if (!dot || !["span.dot", "span.dot.s"].includes(shapeOf(dot)) || !lede || shapeOf(lede) !== "p.lede2") throw new Error("the badge or the lede is missing");
    const column = kids(aside as HtmlElement);
    const lists = column.filter((element) => shapeOf(element) === "ol.do");
    const boxes = column.filter((element) => shapeOf(element) === "div.crit");
    if (lists.length !== 1 || boxes.length > 1) throw new Error("the steps column needs exactly 1 step list and at most 1 criteria block");
    const figures = after.filter((element) => shapeOf(element) !== "h3.refh");
    if (after.length - figures.length > 1 || figures.some((figure) => shapeOf(figure) !== "figure.file")) throw new Error("only reference files may follow the 2 columns");

    const badge = textOf(dot);
    const navLabel = facts.navText === `${badge} ${facts.short}` ? "" : facts.navText.slice(badge.length + 1);
    const ledeText = inlineOf(lede.children);
    return {
      id: facts.key,
      stageId: facts.stageId,
      title: textOf(title as HtmlElement),
      badge,
      tag: textOf(tag as HtmlElement),
      header: hashLines([String(facts.order), facts.short, navLabel, facts.finderLabel ?? "", classesOf(dot).includes("s") ? "small" : "", ledeText]),
      teach: blockEntries(teachBlocks),
      stepsColumn: blockEntries(column.filter((element) => !lists.includes(element) && !boxes.includes(element))),
      steps: kids(lists[0] as HtmlElement).map((item, index) => stepOf(item, `${facts.key}-s${index + 1}`)),
      criteria: boxes.flatMap(kids).map((label) => sha256Hex(inlineOf((expectKids(label, "input", "span")[1] as HtmlElement).children))),
      links: [...linksIn(teach as HtmlElement), ...linksIn(aside as HtmlElement)],
      files: figures.map((figure) => fileOf(figure, facts.stageRepo)),
    };
  } catch (cause) {
    throw new Error(`lesson ${facts.key}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
  }
}

/** The text of every `pre > code` in a lesson, in document order: its diagrams and commands, then its reference files. */
export function lessonCodeOf(section: HtmlElement): string[] {
  return below(section).filter((element) => element.tag === "pre").map(codeOf);
}
