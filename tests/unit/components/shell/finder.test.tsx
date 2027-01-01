// @vitest-environment jsdom
import "./support/next-links";
import { afterEach, describe, expect, it } from "vitest";
import { Finder } from "@/components/shell/finder";
import { ProblemFinder } from "@/components/shell/problem-finder";
import { courseIndex } from "@/content/course-index";
import type { FinderSituation } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { cleanup, click, render } from "../../../helpers/render";
import { course, lessons } from "./support/real-course";
import { staticDom, textOf } from "./support/static-dom";

afterEach(cleanup);

const { situations } = course.finder;
const { getLesson } = courseIndex(course);

/** What a list of hits shows: the hit title, the link's text and target, and the blurb. */
const hitsIn = (scope: Element): (string | null)[][] =>
  [...scope.querySelectorAll(".finder-hit")].map((hit) => [
    textOf(hit.querySelector(".finder-hit-title")),
    textOf(hit.querySelector("a")),
    hit.querySelector("a")?.getAttribute("href") ?? null,
    textOf(hit.querySelector(".finder-hit-blurb")),
  ]);

/** The same 4 facts, from the content. The link text is the lesson's own finder label. */
const expectedHits = (situation: FinderSituation): (string | null)[][] =>
  situation.hits.map((hit) => [hit.title, getLesson(hit.lessonId).finderLabel, `/lessons/${hit.lessonId}/`, hit.blurb]);

const stageOf = (element: Element): string[] => [...element.classList].filter((name) => name.startsWith("stage-"));
const chips = (page: HTMLElement): HTMLButtonElement[] => [...page.querySelectorAll<HTMLButtonElement>(".finder-chips button")];
const pressed = (page: HTMLElement): (string | null)[] => chips(page).filter((chip) => chip.getAttribute("aria-pressed") === "true").map((chip) => chip.textContent);

describe("ProblemFinder without JavaScript, with the real finder page", () => {
  const page = staticDom(<ProblemFinder situations={situations} lessons={lessons} />);

  it("lists every situation under its own heading, with its hits", () => {
    const sections = [...page.querySelectorAll(".finder-results > section")];
    expect(sections).toHaveLength(36);
    expect(sections.map((section) => textOf(section.querySelector("h2")))).toEqual(situations.map((situation) => situation.text));
    expect(sections.map(hitsIn)).toEqual(situations.map(expectedHits));
  });

  it("isn't marked as live, so the stylesheet can tell it from the page a script has taken over", () => {
    expect(page.querySelectorAll(".finder")).toHaveLength(1);
    expect(page.querySelectorAll(".finder-live")).toHaveLength(0);
  });
});

describe("ProblemFinder in the browser, with the real finder page", () => {
  const mount = (): HTMLElement => render(<ProblemFinder situations={situations} lessons={lessons} />);

  it("draws 1 chip per situation, as buttons in a named group", () => {
    const page = mount();
    expect(chips(page).map((chip) => chip.textContent)).toEqual(situations.map((situation) => situation.text));
    expect(chips(page)).toHaveLength(36);
    expect(chips(page).every((chip) => chip.type === "button" && chip.hasAttribute("aria-pressed"))).toBe(true);
    const group = page.querySelector(".finder-chips");
    expect([group?.getAttribute("role"), group?.getAttribute("aria-label")]).toEqual(["group", "Situations"]);
    expect(page.querySelectorAll(".finder-live")).toHaveLength(1);
  });

  it("has the first situation picked at the start, and lists only its hits in a polite live region", () => {
    const page = mount();
    expect(pressed(page)).toEqual(["I want to switch models without a rewrite"]);
    const results = page.querySelector(".finder-results");
    expect(results?.getAttribute("aria-live")).toBe("polite");
    expect(hitsIn(results as Element)).toEqual([
      ["The model seam", "Model and runtime", "/lessons/m1/", "Own your types. Put one adapter behind them."],
      ["Claude adapter", "Claude adapter", "/lessons/c1/", "Same seam, second provider."],
    ]);
    expect(page.querySelectorAll(".finder-results h2")).toHaveLength(0);
  });

  it("lists a situation's hits when its chip is picked, and unpicks the one before", () => {
    const page = mount();
    for (const at of [7, 35, 0]) {
      const situation = situations[at] as FinderSituation;
      click(chips(page)[at]);
      expect(pressed(page)).toEqual([situation.text]);
      expect(hitsIn(page.querySelector(".finder-results") as Element)).toEqual(expectedHits(situation));
    }
  });

  it("draws a pick's hits as new elements, so the live region has something added to read", () => {
    const page = mount();
    const before = page.querySelector(".finder-hit");
    click(chips(page)[1]);
    expect(before?.isConnected).toBe(false);
    expect(page.querySelectorAll(".finder-results > .finder-hits")).toHaveLength(1);
  });

  it("colors a chip by the stage of its first hit, and a hit by the stage of its own lesson", () => {
    const page = mount();
    expect(chips(page).map(stageOf)).toEqual(situations.map((situation) => [stageClass(getLesson((situation.hits[0] as { lessonId: string }).lessonId).stageId)]));
    const mixed = situations.findIndex((situation) => new Set(situation.hits.map((hit) => getLesson(hit.lessonId).stageId)).size > 1);
    click(chips(page)[mixed]);
    expect([...page.querySelectorAll(".finder-hit")].map(stageOf)).toEqual((situations[mixed] as FinderSituation).hits.map((hit) => [stageClass(getLesson(hit.lessonId).stageId)]));
  });
});

describe("ProblemFinder, when the finder page and the lessons don't fit", () => {
  const one = (lessonId: string): FinderSituation[] => [{ text: "A situation", hits: [{ lessonId, title: "A hit", blurb: "A blurb." }] }];

  it("stops the build on a hit that names no lesson", () => {
    expect(() => staticDom(<ProblemFinder situations={one("zz9")} lessons={lessons} />)).toThrow('The finder hit "A hit" names the lesson "zz9", and the course has no such lesson.');
  });

  it("stops the build on a hit whose lesson has no finder label", () => {
    expect(getLesson("capstone").finderLabel).toBeNull();
    expect(() => staticDom(<ProblemFinder situations={one("capstone")} lessons={lessons} />)).toThrow('The finder hit "A hit" names the lesson "capstone", which has no finderLabel.');
  });

  it("stops the build on a situation with no hit", () => {
    expect(() => staticDom(<ProblemFinder situations={[{ text: "Nothing fits", hits: [] }]} lessons={lessons} />)).toThrow('The finder situation "Nothing fits" has no hit.');
  });
});

describe("Finder", () => {
  it("draws an empty group and an empty live region when it is given no situation", () => {
    const page = render(<Finder choices={[]} />);
    expect(chips(page)).toHaveLength(0);
    expect(page.querySelector(".finder-results")?.children).toHaveLength(0);
  });
});
