import type { DiagramBlock } from "@/content/types";

/** The name a diagram with no title goes by, for a screen reader. */
const FALLBACK_NAME: Readonly<Record<DiagramBlock["variant"], string>> = {
  layout: "File layout",
  flow: "Flow diagram",
};

/**
 * A file layout or a flow drawn in text. It is shown as written and never
 * highlighted. The `pre` scrolls inside itself, so it takes focus and has a name.
 */
export function DiagramBox({ block }: { readonly block: DiagramBlock }) {
  return (
    <figure className="diagram">
      {block.title === null ? null : <figcaption>{block.title}</figcaption>}
      <pre tabIndex={0} role="group" aria-label={block.title ?? FALLBACK_NAME[block.variant]}>
        <code>{block.code}</code>
      </pre>
    </figure>
  );
}
