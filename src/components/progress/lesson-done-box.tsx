"use client";

import { ProgressBox } from "./progress-box";

/** The lesson's own "Done" box. It is ticked by hand: ticking every step does not tick it. */
export function LessonDoneBox({ lessonId }: { readonly lessonId: string }) {
  return (
    <ProgressBox list="completedLessons" itemId={lessonId} className="box lesson-done-box">
      Done
    </ProgressBox>
  );
}
