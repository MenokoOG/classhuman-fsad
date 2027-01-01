import type { DocsBlock } from "@/content/types";
import { InlineText } from "./inline-text";

/** "Read in the docs": a list of links, each with the plain text that follows it, if any. */
export function DocsList({ block }: { readonly block: DocsBlock }) {
  return (
    <ul className="docs">
      {block.items.map((item, at) => (
        <li key={at}>
          <InlineText text={[item.link]} />
          {item.after}
        </li>
      ))}
    </ul>
  );
}
