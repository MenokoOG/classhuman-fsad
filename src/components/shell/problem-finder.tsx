import type { FinderSituation, Lesson } from "@/content/types";
import { Finder, type FinderChoice, type FinderHitView } from "./finder";

interface ProblemFinderProps {
  /** The finder page's situations. */
  readonly situations: readonly FinderSituation[];
  /** Every lesson of the course. A hit takes its link text and its stage from here. */
  readonly lessons: readonly Lesson[];
}

/**
 * The problem finder for a page. It joins each hit of the finder page to its
 * lesson at build time, so the browser gets only what the chips and the
 * results show, and no lesson text.
 *
 * @throws Error when a hit names a lesson the course doesn't have or one with no finder label, or a situation has no hit. That fails the build.
 */
export function ProblemFinder({ situations, lessons }: ProblemFinderProps) {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));

  const view = (hit: FinderSituation["hits"][number]): FinderHitView => {
    const lesson = byId.get(hit.lessonId);
    if (!lesson) throw new Error(`The finder hit "${hit.title}" names the lesson "${hit.lessonId}", and the course has no such lesson.`);
    if (lesson.finderLabel === null) throw new Error(`The finder hit "${hit.title}" names the lesson "${hit.lessonId}", which has no finderLabel.`);
    return { lessonId: lesson.id, stageId: lesson.stageId, label: lesson.finderLabel, title: hit.title, blurb: hit.blurb };
  };

  const choices = situations.map((situation): FinderChoice => {
    const hits = situation.hits.map(view);
    const [first] = hits;
    if (!first) throw new Error(`The finder situation "${situation.text}" has no hit.`);
    return { text: situation.text, stageId: first.stageId, hits };
  });

  return <Finder choices={choices} />;
}
