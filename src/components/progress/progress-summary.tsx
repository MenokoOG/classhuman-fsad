"use client";

import { useCourseIndex, useProgress } from "@/components/providers/progress-provider";
import { countLists } from "@/progress/count-progress";
import { findUnknownItems } from "@/progress/find-unknown-items";

/** What is saved in this browser: lessons done, steps done and criteria met, each against the course's total. */
export function ProgressSummary() {
  const { course } = useCourseIndex();
  const { state } = useProgress();
  const counts = countLists(state, course);
  const unknown = findUnknownItems(state, course).length;
  return (
    <>
      <ul className="progress-summary">
        <li>
          <strong>{`${counts.completedLessons.done} of ${counts.completedLessons.total}`}</strong> lessons done
        </li>
        <li>
          <strong>{`${counts.doneSteps.done} of ${counts.doneSteps.total}`}</strong> steps done
        </li>
        <li>
          <strong>{`${counts.metCriteria.done} of ${counts.metCriteria.total}`}</strong> criteria met
        </li>
      </ul>
      {unknown === 0 ? null : (
        <p className="progress-unknown">
          {unknown === 1
            ? "1 saved item is from another version of the course, so it is not counted."
            : `${unknown} saved items are from another version of the course, so they are not counted.`}
        </p>
      )}
    </>
  );
}
