"use client";

import { useCourseIndex, useProgress } from "@/components/providers/progress-provider";
import { countLessonBoxes } from "@/progress/count-progress";
import { ProgressGuard } from "./progress-guard";

function Count({ lessonId }: { readonly lessonId: string }) {
  const { course } = useCourseIndex();
  const { done, total } = countLessonBoxes(useProgress().state, course, lessonId);
  return <p className="box-count">{total === 0 ? "" : `${done} of ${total} boxes ticked`}</p>;
}

/** "N of M boxes ticked" for one lesson, where M is its steps plus its criteria. Empty for a lesson the course does not have. */
export function BoxCount({ lessonId }: { readonly lessonId: string }) {
  return (
    <ProgressGuard what="The box count">
      <Count lessonId={lessonId} />
    </ProgressGuard>
  );
}
