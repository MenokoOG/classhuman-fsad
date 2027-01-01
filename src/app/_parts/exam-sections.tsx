import { BlockList } from "@/components/content/block-list";
import type { Block } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { headingSections } from "./heading-sections";

interface ExamSectionsProps {
  /** The exam maps page's blocks. A heading with an anchor opens an exam's section. */
  readonly blocks: readonly Block[];
  /** The stage whose color each section takes, by the section's anchor. */
  readonly stages: Readonly<Record<string, string>>;
  /** The content file the blocks come from, for the error message. */
  readonly file: string;
}

/**
 * The exam maps, 1 section per exam, each inside its stage's color class so
 * its heading, table and bars take that color. What comes before the first
 * exam is drawn as it is.
 *
 * @throws Error when a section's anchor has no stage. That fails the build, so an exam can't ship without its color.
 */
export function ExamSections({ blocks, stages, file }: ExamSectionsProps) {
  return (
    <>
      {headingSections(blocks, (heading) => heading.anchor !== null).map((section, at) => {
        const anchor = section.heading?.anchor ?? null;
        if (section.heading === null || anchor === null) return <BlockList key={at} blocks={section.blocks} />;
        const stageId = Object.hasOwn(stages, anchor) ? stages[anchor] : undefined;
        if (stageId === undefined) throw new Error(`${file}:${section.heading.line}: the section "${anchor}" has no stage color.`);
        return (
          <section key={anchor} className={`exam ${stageClass(stageId)}`} aria-labelledby={anchor}>
            <BlockList blocks={section.blocks} />
          </section>
        );
      })}
    </>
  );
}
