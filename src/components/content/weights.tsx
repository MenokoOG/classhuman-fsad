import type { WeightsBlock } from "@/content/types";
import { WeightsBar } from "@/design/weights-bar";

/** Exam domain weights: each label and value as text, over a bar that shows the value. */
export function Weights({ block }: { readonly block: WeightsBlock }) {
  return (
    <ul className="weights">
      {block.rows.map((row, at) => (
        <li key={at}>
          <strong className="weight-label">{row.label}</strong>
          <span className="weight-value">{row.value}</span>
          <WeightsBar bar={row.bar} />
        </li>
      ))}
    </ul>
  );
}
