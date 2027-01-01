import { act, type ReactNode } from "react";
import { loadCourse } from "@/content/load-course";
import { toProgressIndex } from "@/content/to-progress-index";
import { courseLessons } from "@/content/walk-course";
import type { Inline, InlineText } from "@/content/types";
import type { ProgressStore } from "@/progress/progress-store";
import { MemoryStorage } from "../../../../fixtures/memory-storage";
import { makeStore, WithProgress } from "../../../../helpers/progress";

/** The real course, read from `content/`. Shell tests render it, so a change in the content shows here. */
export const course = loadCourse();
export const lessons = courseLessons(course);
export const index = toProgressIndex(course);

/** A store for the real course over storage that holds nothing. */
export const realStore = (): ProgressStore => makeStore(new MemoryStorage(), index);

/** A progress provider over the real course. */
export function WithCourse({ children, store }: { readonly children: ReactNode; readonly store?: ProgressStore }) {
  return (
    <WithProgress course={index} store={store ?? realStore()}>
      {children}
    </WithProgress>
  );
}

/** Tick or untick a lesson's "Done" box through the store, as the box on the lesson page does. */
export function setLessonDone(store: ProgressStore, lessonId: string, done: boolean): void {
  act(() => store.setItem("completedLessons", lessonId, done));
}

const plainOf = (inline: Inline): string => ("text" in inline ? inline.text : inline.children.map(plainOf).join(""));

/** Inline text as the plain words a reader sees. */
export const plain = (text: InlineText): string => text.map(plainOf).join("");
