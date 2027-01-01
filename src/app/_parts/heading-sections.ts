import type { Block, HeadingBlock } from "@/content/types";

/** A run of blocks under 1 heading. `heading` is null for what comes before the first one. `blocks` holds the heading too. */
export interface HeadingSection {
  readonly heading: HeadingBlock | null;
  readonly blocks: readonly Block[];
}

/**
 * Split a page's blocks into sections, so a route can wrap each one: a
 * column, or a stage color. A section opens at each heading `opens` says
 * yes to. Every block lands in 1 section, in order.
 */
export function headingSections(blocks: readonly Block[], opens: (heading: HeadingBlock) => boolean = () => true): HeadingSection[] {
  const sections: { heading: HeadingBlock | null; blocks: Block[] }[] = [];
  for (const block of blocks) {
    const last = sections.at(-1);
    if (block.kind === "heading" && opens(block)) sections.push({ heading: block, blocks: [block] });
    else if (last) last.blocks.push(block);
    else sections.push({ heading: null, blocks: [block] });
  }
  return sections;
}
