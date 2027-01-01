"use client";

import { useCourseIndex, useProgress } from "@/components/providers/progress-provider";
import { countStageLessons } from "@/progress/count-progress";

/** "N of M done" for the lessons of one stage. */
export function StageCount({ stageId }: { readonly stageId: string }) {
  const { course } = useCourseIndex();
  const { done, total } = countStageLessons(useProgress().state, course, stageId);
  return <span className="stage-count">{`${done} of ${total} done`}</span>;
}
