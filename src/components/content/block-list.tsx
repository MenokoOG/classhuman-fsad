import type { Block, Lesson } from "@/content/types";
import { CodeBox } from "./code-box";
import { CriteriaList } from "./criteria-list";
import { DataTable } from "./data-table";
import { DiagramBox } from "./diagram-box";
import { DocsList } from "./docs-list";
import { FactsList } from "./facts-list";
import { InlineText } from "./inline-text";
import { NoteBox } from "./note-box";
import { Reveal } from "./reveal";
import { StepList } from "./step-list";
import { Weights } from "./weights";

interface BlockListProps {
  readonly blocks: readonly Block[];
  /** The lesson the blocks belong to. Leave it out on a page. */
  readonly lesson?: Pick<Lesson, "id" | "files">;
  /** The level of a `###` heading here. 2 under a page's `h1`, 3 under a section that has its own `h2`. */
  readonly headingLevel?: 2 | 3;
}

/** A list of content blocks, in order. Each kind has 1 component or 1 element. */
export function BlockList({ blocks, lesson, headingLevel = 2 }: BlockListProps) {
  const lessonId = lesson?.id;
  const Heading = headingLevel === 2 ? "h2" : "h3";

  const view = (block: Block, key: number) => {
    switch (block.kind) {
      case "paragraph":
        return (
          <p key={key}>
            <InlineText text={block.text} lessonId={lessonId} />
          </p>
        );
      case "small":
        return (
          <p key={key} className="small">
            <InlineText text={block.text} lessonId={lessonId} />
          </p>
        );
      case "heading":
        return (
          <Heading key={key} id={block.anchor ?? undefined} className={block.anchor === null ? "block-heading" : "block-heading block-heading-anchor"}>
            {block.text}
          </Heading>
        );
      case "list": {
        const List = block.ordered ? "ol" : "ul";
        return (
          <List key={key} className="block-items">
            {block.items.map((item, at) => (
              <li key={at}>
                <InlineText text={item} lessonId={lessonId} />
              </li>
            ))}
          </List>
        );
      }
      case "quote":
        return (
          <blockquote key={key}>
            <p>
              <InlineText text={block.text} lessonId={lessonId} />
            </p>
          </blockquote>
        );
      case "command":
        return <CodeBox key={key} caption={block.lang} code={block.code} lang={block.lang} command />;
      case "docs":
        return <DocsList key={key} block={block} />;
      case "table":
        return <DataTable key={key} block={block} lessonId={lessonId} />;
      case "note":
        return <NoteBox key={key} block={block} lessonId={lessonId} />;
      case "facts":
        return <FactsList key={key} block={block} lessonId={lessonId} />;
      case "reveal":
        return <Reveal key={key} block={block} lessonId={lessonId} />;
      case "diagram":
        return <DiagramBox key={key} block={block} />;
      case "criteria":
        return <CriteriaList key={key} block={block} lessonId={lessonId} />;
      case "weights":
        return <Weights key={key} block={block} />;
      case "steps":
        return <StepList key={key} block={block} lessonId={lessonId} files={lesson?.files ?? []} />;
      default: {
        // The switch covers every kind the types know. A new kind that reaches here stops the build and names itself.
        const unknown: { readonly kind: string; readonly line: number } = block satisfies never;
        throw new Error(`No component renders a "${unknown.kind}" block (line ${unknown.line}).`);
      }
    }
  };

  return <>{blocks.map(view)}</>;
}
