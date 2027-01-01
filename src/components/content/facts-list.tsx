import type { FactKind, FactsBlock } from "@/content/types";
import { InlineText } from "./inline-text";

interface FactsListProps {
  readonly block: FactsBlock;
  readonly lessonId?: string;
}

/** The Build, Test and Not tested rows are marked. The term itself says which is which, so the mark is never the only sign. */
const FACT_CLASS: Readonly<Record<FactKind, string>> = {
  build: "fact fact-build",
  test: "fact fact-test",
  "not-tested": "fact fact-not-tested",
  other: "fact",
};

/** Terms with their text, as a description list. */
export function FactsList({ block, lessonId }: FactsListProps) {
  return (
    <dl className="facts">
      {block.rows.map((row, at) => (
        <div key={at} className={FACT_CLASS[row.kind]}>
          <dt>{row.term}</dt>
          <dd>
            <InlineText text={row.text} lessonId={lessonId} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
