"use client";

import { useCourseIndex, useProgress } from "@/components/providers/progress-provider";
import { countStageLessons } from "@/progress/count-progress";
import { ProgressGuard } from "./progress-guard";

function Count({ stageId }: { readonly stageId: string }) {
  const { course } = useCourseIndex();
  const { done, total } = countStageLessons(useProgress().state, course, stageId);
  return <span className="stage-count">{`${done} of ${total} done`}</span>;
}

/** "N of M done" for the lessons of one stage. It's a span, so it can sit inside a paragraph. */
export function StageCount({ stageId }: { readonly stageId: string }) {
  return (
    <ProgressGuard what="This count" inline>
      <Count stageId={stageId} />
    </ProgressGuard>
  );
}
