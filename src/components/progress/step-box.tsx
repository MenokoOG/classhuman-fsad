"use client";

import { ProgressBox } from "./progress-box";

/** The box at the end of one step. The words are the course's own. */
export function StepBox({ stepId }: { readonly stepId: string }) {
  return (
    <ProgressBox list="doneSteps" itemId={stepId} className="box step-box">
      Done, and the check matched
    </ProgressBox>
  );
}
