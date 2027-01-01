"use client";

import { useProgress } from "@/components/providers/progress-provider";

interface DoneMarkProps {
  readonly lessonId: string;
  /** What a screen reader says for the link this sits in. */
  readonly name: string;
}

/**
 * Inside a map stop or a lesson strip link: the link's spoken name, and a
 * check mark once the lesson is done. A done lesson's name ends with ", done".
 *
 * The name is 1 piece of text on purpose. Hidden text set beside the words a
 * sighted reader sees is read with a space before each piece, which would
 * give "Model , done". So the link marks its visible words as hidden from a
 * screen reader, and this holds the whole name.
 *
 * Until the browser has read storage, no lesson is done, as the server rendered it.
 */
export function DoneMark({ lessonId, name }: DoneMarkProps) {
  const done = useProgress().state.completedLessons.includes(lessonId);
  return (
    <>
      <span className="visually-hidden">{done ? `${name}, done` : name}</span>
      {done ? (
        <svg className="done-mark" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <circle cx="8" cy="8" r="8" />
          <path d="M4.3 8.4 7 11l4.8-5.6" />
        </svg>
      ) : null}
    </>
  );
}
