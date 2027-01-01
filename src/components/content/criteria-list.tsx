import { CriterionBox } from "@/components/progress/criterion-box";
import type { CriteriaBlock } from "@/content/types";
import { InlineText } from "./inline-text";

interface CriteriaListProps {
  readonly block: CriteriaBlock;
  readonly lessonId?: string;
}

/** The "You're done when" boxes. Each criterion's text, rendered here on the server, is its box's label. */
export function CriteriaList({ block, lessonId }: CriteriaListProps) {
  return (
    <ul className="criteria">
      {block.items.map((item) => (
        <li key={item.id}>
          <CriterionBox criterionId={item.id}>
            <InlineText text={item.text} lessonId={lessonId} />
          </CriterionBox>
        </li>
      ))}
    </ul>
  );
}
