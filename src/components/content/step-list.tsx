import type { ReferenceFile, StepsBlock } from "@/content/types";
import { StepItem } from "./step-item";

interface StepListProps {
  readonly block: StepsBlock;
  readonly lessonId?: string;
  /** The lesson's reference files, which the steps' `File:` lines name. */
  readonly files: readonly ReferenceFile[];
}

/** The numbered steps of a lesson. */
export function StepList({ block, lessonId, files }: StepListProps) {
  return (
    <ol className="step-list">
      {block.steps.map((step) => (
        <StepItem key={step.id} step={step} lessonId={lessonId} files={files} />
      ))}
    </ol>
  );
}
