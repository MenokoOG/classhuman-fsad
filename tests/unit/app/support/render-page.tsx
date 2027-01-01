import "../../components/shell/support/next-links";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TrainerNotesProvider } from "@/components/providers/trainer-notes-provider";
import { loadCourse } from "@/content/load-course";
import { toProgressIndex } from "@/content/to-progress-index";
import { courseLessons } from "@/content/walk-course";
import type { Inline, InlineText } from "@/content/types";
import { createStoredFlag } from "@/lib/stored-flag";
import { MemoryStorage } from "../../../fixtures/memory-storage";
import { makeStore, WithProgress } from "../../../helpers/progress";

/** The real course, read from `content/` the way the build reads it. */
export const course = loadCourse();
export const lessons = courseLessons(course);
export const index = toProgressIndex(course);

/** The HTML the build writes for a page: the layout's providers around it, and no effect run. */
export function pageMarkup(page: ReactNode): string {
  return renderToStaticMarkup(
    <WithProgress course={index} store={makeStore(new MemoryStorage(), index)}>
      <TrainerNotesProvider flag={createStoredFlag("test:notes", () => new MemoryStorage())}>{page}</TrainerNotesProvider>
    </WithProgress>,
  );
}

/** That HTML as a document to query. Needs the jsdom environment. */
export function pageDom(page: ReactNode): HTMLElement {
  return new DOMParser().parseFromString(pageMarkup(page), "text/html").body;
}

/** The text of an element with runs of white space made 1 space. */
export const textOf = (element: Element | null | undefined): string => (element?.textContent ?? "").replace(/\s+/g, " ").trim();

/** The text of every element that matches. */
export const texts = (root: ParentNode, selector: string): string[] => [...root.querySelectorAll(selector)].map((each) => textOf(each));

/** The href of every link that matches. */
export const hrefs = (root: ParentNode, selector: string): (string | null)[] => [...root.querySelectorAll(selector)].map((each) => each.getAttribute("href"));

const plainOf = (inline: Inline): string => ("text" in inline ? inline.text : inline.children.map(plainOf).join(""));

/** Inline text as the plain words a reader sees. */
export const plain = (text: InlineText): string => text.map(plainOf).join("");

/** The levels of a page's headings, in order. A page has 1 `h1`, and no level is skipped on the way down. */
export function headingLevels(root: ParentNode): number[] {
  return [...root.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((heading) => Number(heading.tagName.slice(1)));
}

/** True when the headings start at 1, hold 1 `h1`, and never step down by more than 1 level. */
export function headingsInOrder(levels: readonly number[]): boolean {
  return levels[0] === 1 && levels.filter((level) => level === 1).length === 1 && levels.every((level, at) => at === 0 || level - (levels[at - 1] ?? 0) <= 1);
}
