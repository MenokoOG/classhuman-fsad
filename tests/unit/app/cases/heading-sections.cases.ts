import { describe, expect, it } from "vitest";
import { headingSections } from "@/app/_parts/heading-sections";
import type { Block, HeadingBlock, ParagraphBlock } from "@/content/types";

const heading = (text: string, anchor: string | null = null): HeadingBlock => ({ kind: "heading", line: 1, text, anchor });
const paragraph = (text: string): ParagraphBlock => ({ kind: "paragraph", line: 1, text: [{ kind: "text", text }] });

describe("headingSections", () => {
  it("gives no section for no blocks", () => {
    expect(headingSections([])).toEqual([]);
  });

  it("opens a section at every heading, and keeps the heading as the section's first block", () => {
    const blocks: Block[] = [heading("One"), paragraph("a"), paragraph("b"), heading("Two"), paragraph("c")];
    expect(headingSections(blocks)).toEqual([
      { heading: blocks[0], blocks: blocks.slice(0, 3) },
      { heading: blocks[3], blocks: blocks.slice(3) },
    ]);
  });

  it("puts what comes before the first heading in a section with no heading", () => {
    const blocks: Block[] = [paragraph("lead"), heading("One"), paragraph("a")];
    expect(headingSections(blocks)).toEqual([
      { heading: null, blocks: [blocks[0]] },
      { heading: blocks[1], blocks: blocks.slice(1) },
    ]);
  });

  it("splits only at the headings the caller asks for, and leaves the others inside their section", () => {
    const blocks: Block[] = [paragraph("lead"), heading("AWS", "exam-aws"), heading("Weights"), paragraph("a"), heading("Google", "exam-google")];
    const sections = headingSections(blocks, (each) => each.anchor !== null);
    expect(sections.map((section) => section.heading?.anchor ?? null)).toEqual([null, "exam-aws", "exam-google"]);
    expect(sections[1]?.blocks).toEqual(blocks.slice(1, 4));
  });

  it("keeps every block, once, in order", () => {
    const blocks: Block[] = [heading("One"), heading("Two"), paragraph("a")];
    expect(headingSections(blocks).flatMap((section) => section.blocks)).toEqual(blocks);
  });
});
