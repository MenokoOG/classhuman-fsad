"use client";

import type { ReactNode } from "react";
import { ProgressBox } from "./progress-box";

interface CriterionBoxProps {
  readonly criterionId: string;
  /** The criterion's text, already rendered on the server. It is the box's label. */
  readonly children: ReactNode;
}

/** One "You're done when" box. */
export function CriterionBox({ criterionId, children }: CriterionBoxProps) {
  return (
    <ProgressBox list="metCriteria" itemId={criterionId} className="box criterion-box">
      {children}
    </ProgressBox>
  );
}
