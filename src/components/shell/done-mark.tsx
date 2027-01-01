"use client";

import { useProgress } from "@/components/providers/progress-provider";
import { UnitErrorBoundary } from "./unit-error-boundary";

interface DoneMarkProps {
  readonly lessonId: string;
  /** What a screen reader says for the link this sits in. */
  readonly name: string;
}

function Mark({ lessonId, name }: DoneMarkProps) {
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
 *
 * It sits inside a link, where no message fits. So when progress code fails
 * here, the link keeps its plain name and still works, the failure is logged,
 * and the counts on the page say what stopped.
 */
export function DoneMark({ lessonId, name }: DoneMarkProps) {
  return (
    <UnitErrorBoundary unit="progress" fallback={<span className="visually-hidden">{name}</span>}>
      <Mark lessonId={lessonId} name={name} />
    </UnitErrorBoundary>
  );
}
