import { createHash } from "node:crypto";
import { blockEntries, codeOf, hashLines, sha256Hex } from "./html-blocks";
import { census } from "./html-census";
import { heroTextFromSource } from "./html-hero";
import { inlineAfterLabel, inlineOf } from "./html-inline";
import { lessonCodeOf, lessonOf } from "./html-lesson";
import { readScript } from "./html-script";
import { attr, below, expectKids, findAll, kids, parseHtml, shapeOf, textOf } from "./html-tree";
import type { HtmlElement } from "./html-tree";
import type { Manifest, ManifestLesson } from "./manifest-types";

/** Everything the parity test takes from the source page. */
export interface SourceReading {
  readonly manifest: Manifest;
  /** The page's `title`, and the description in its `claude:search` meta tag. */
  readonly title: string;
  readonly description: string;
  /** The headings of the 4 bands that became titled pages. The manifest has no place for them, so the test compares them itself. */
  readonly pageTitles: Readonly<Record<"laws" | "exam-maps" | "tested" | "about", string>>;
  /** The text of every code block, by lesson id, in document order. `setup` here is the setup page's 1 diagram. */
  readonly lessonCode: ReadonlyMap<string, readonly string[]>;
  readonly setupPageCode: readonly string[];
  /** How often each character reference was decoded. */
  readonly references: ReadonlyMap<string, number>;
}

/** The 1 approved wording change: the about page's copyright line lost 3 words and gained a license line. */
const COPYRIGHT_SOURCE = "Copyright 2026 classHuman AI LLC. All rights reserved.";
const COPYRIGHT_SITE = ["Copyright 2026 classHuman AI LLC.", "Code and course content are licensed under the Apache License, Version 2.0."];
const TOP = ["header.hero", "section.band.mapband", "section.band", "section.band.laws", "section.band.setup", "nav.scroll", "section.lesson.band", "script"];

const slug = (title: string): string => title.toLowerCase().replaceAll(" ", "-");
const first = (element: HtmlElement, ...shapes: string[]): HtmlElement => expectKids(element, ...shapes)[0] as HtmlElement;

/** The children of a band's `div.wrap`, after its `h2`. */
const afterTitle = (band: HtmlElement): HtmlElement[] => expectKids(first(band, "div.wrap"), "h2", "...").slice(1);
const titleOf = (band: HtmlElement): string => textOf(first(first(band, "div.wrap"), "h2", "..."));

/**
 * Read the source page with this folder's own tokenizer and build the
 * manifest from it. It shares no code with the tool that wrote the content
 * files, so a fault in that tool can't cancel itself out here.
 *
 * @param bytes the page, as read from disk.
 * @throws Error naming the place, on markup this reader doesn't know.
 */
export function readSourcePage(bytes: Uint8Array, name = "index.html"): SourceReading {
  const { root, references } = parseHtml(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  const [head, body] = expectKids(first(root, "html"), "head", "body");
  const top = kids(body as HtmlElement);
  const stray = top.find((element) => !TOP.includes(shapeOf(element)));
  if (stray) throw new Error(`the body holds <${shapeOf(stray)}>, which isn't one of its known parts`);
  const one = (shape: string, id?: string): HtmlElement => {
    const found = top.filter((element) => shapeOf(element) === shape && element.attrs.get("id") === id);
    if (found.length !== 1) throw new Error(`the body holds ${found.length} <${shape}>${id ? ` with the id ${id}` : ""}, expected 1`);
    return found[0] as HtmlElement;
  };
  const scripts = top.filter((element) => element.tag === "script" && !element.attrs.has("src"));
  if (scripts.length !== 1) throw new Error(`the body holds ${scripts.length} inline scripts, expected 1`);
  const script = readScript(textOf(scripts[0] as HtmlElement));
  const nav = one("nav.scroll");
  const navText = new Map(kids(nav).filter((link) => link.attrs.has("data-k")).map((link) => [attr(link, "data-k"), textOf(link)]));
  const sections = new Map(top.filter((element) => shapeOf(element) === "section.lesson.band").map((section) => [attr(section, "id").slice("lesson-".length), section]));

  const [hero, heroBand] = expectKids(one("header.hero", "top"), "svg", "div.band");
  const [brand, title, lede, cta] = expectKids(first(heroBand as HtmlElement, "div.wrap"), "p.brand", "h1", "p.lede", "p.cta");
  const [ctaStart, ctaPath] = expectKids(cta as HtmlElement, "a", "a");
  const [mapTitle, mapIntro, mapDrawing] = expectKids(first(one("section.band.mapband"), "div.wrap"), "h2", "p", "svg", "div.pbar", "p.prog");
  const [pathTitle, pathIntro, cards] = expectKids(first(one("section.band", "path"), "div.wrap"), "h2", "p", "ol.stages");

  const lessons: ManifestLesson[] = [];
  const stageOfLesson = new Map<string, string>();
  const stages = kids(cards as HtmlElement).map((card, index) => {
    const [names, rest] = expectKids(card, "div.sh", "div");
    const [stageTitle, subject, label] = expectKids(names as HtmlElement, "b", "span", "em").map(textOf);
    const [blurb, after, lead, go, keys] = expectKids(rest as HtmlElement, "p", "p", "p", "a.go", "span.sp");
    const id = slug(stageTitle as string);
    const repo = id === "raise-the-second-nest" ? "rookery-ts" : "rookery";
    attr(keys as HtmlElement, "data-ks").split(" ").forEach((key, place) => {
      const section = sections.get(key);
      const short = script.lessons[lessons.length];
      if (!section || short?.key !== key) throw new Error(`lesson ${key} of stage ${id} has no section, or the script lists another lesson at this place`);
      stageOfLesson.set(key, id);
      lessons.push(lessonOf(section, { key, stageId: id, stageRepo: repo, order: place + 1, short: short.short, navText: navText.get(key) ?? "", finderLabel: script.names.get(key) }));
    });
    const parts = [id, String(index + 1), stageTitle, subject, label, repo, textOf(go as HtmlElement)] as string[];
    const texts = [inlineOf((blurb as HtmlElement).children), inlineAfterLabel(after as HtmlElement, ["After this you can:"]).text, inlineAfterLabel(lead as HtmlElement, ["Show your lead:"]).text];
    return { id, hash: hashLines([...parts, ...texts]) };
  });
  if (lessons.length !== sections.size || lessons.length !== script.lessons.length) throw new Error("the stage cards, the lesson sections and the script don't list the same lessons");

  const setupBand = one("section.band.setup");
  const [columns, system] = expectKids(setupBand, "div.wrap.grid2", "div.wrap");
  const examParts = expectKids(first(one("section.band", "exam"), "div.wrap"), "h2", "p", "div", "div", "div");
  const about = afterTitle(one("section.band", "license"));
  if (about[1] === undefined || shapeOf(about[1]) !== "p" || textOf(about[1]) !== COPYRIGHT_SOURCE) throw new Error("the about band's second paragraph isn't the copyright line");
  about.splice(1, 1, ...COPYRIGHT_SITE.map((text): HtmlElement => ({ tag: "p", attrs: new Map(), children: [text], at: (about[1] as HtmlElement).at })));
  const [finderTitle, finderIntro] = expectKids(first(one("section.band", "find"), "div.wrap"), "h2", "p", "div.chips", "div.found");

  const home = [textOf(title as HtmlElement), textOf(brand as HtmlElement), inlineOf((lede as HtmlElement).children), textOf(ctaStart as HtmlElement), textOf(ctaPath as HtmlElement)];
  const map = [textOf(mapTitle as HtmlElement), textOf(mapIntro as HtmlElement), attr(mapDrawing as HtmlElement, "aria-label"), textOf(pathTitle as HtmlElement), inlineOf((pathIntro as HtmlElement).children)];
  const finder = [textOf(finderTitle as HtmlElement), inlineOf((finderIntro as HtmlElement).children), ...script.finder.flatMap((each) => [each.text, ...each.hits.flatMap((hit) => [hit.lessonId, hit.title, hit.blurb])])];
  const rows = script.rows.flatMap((rowTitle, index) => {
    const ids = script.lessons.filter((lesson) => lesson.row === index).map((lesson) => stageOfLesson.get(lesson.key) as string);
    return [rowTitle, [...new Set(ids)].join(",")];
  });
  const description = findAll(head as HtmlElement, "meta").filter((meta) => meta.attrs.get("name") === "claude:search");
  if (description.length !== 1) throw new Error("the head needs exactly 1 claude:search meta tag");

  const manifest: Manifest = {
    formatVersion: 1,
    source: { name, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length },
    totals: census(body as HtmlElement, [nav, cta as HtmlElement], stages.length, lessons.length),
    lessons,
    stages,
    pages: {
      home: hashLines([...home, ...map]),
      laws: blockEntries(afterTitle(one("section.band.laws"))),
      setup: blockEntries([...kids(columns as HtmlElement).flatMap(kids), ...kids(system as HtmlElement)]),
      "exam-maps": blockEntries([examParts[1] as HtmlElement, ...examParts.slice(2).flatMap(kids)]),
      finder: hashLines(finder),
      tested: blockEntries(afterTitle(one("section.band.setup", "tested"))),
      about: blockEntries(about),
    },
    map: hashLines(rows),
    hero: sha256Hex(heroTextFromSource(hero as HtmlElement)),
    exceptions: [{ id: "copyright-and-license", page: "about", block: 2 }],
  };
  return {
    manifest,
    title: textOf(expectKids(head as HtmlElement, "meta", "meta", "title", "...")[2] as HtmlElement),
    description: attr(description[0] as HtmlElement, "content"),
    pageTitles: { laws: titleOf(one("section.band.laws")), "exam-maps": titleOf(one("section.band", "exam")), tested: titleOf(one("section.band.setup", "tested")), about: titleOf(one("section.band", "license")) },
    lessonCode: new Map([...sections].map(([key, section]) => [key, lessonCodeOf(section)])),
    setupPageCode: below(setupBand).filter((element) => element.tag === "pre").map(codeOf),
    references,
  };
}

/** The manifest, re-derived from the source page. */
export function manifestFromHtml(bytes: Uint8Array, name?: string): Manifest {
  return readSourcePage(bytes, name).manifest;
}
