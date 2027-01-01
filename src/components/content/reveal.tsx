import type { RevealBlock } from "@/content/types";
import { Disclosure } from "./disclosure";
import { InlineText } from "./inline-text";

interface RevealProps {
  readonly block: RevealBlock;
  readonly lessonId?: string;
}

const LABEL: Readonly<Record<RevealBlock["variant"], string>> = {
  "self-check": "Self-check:",
  "try-first": "Try first:",
};

/** A question with its answer folded under it. It saves nothing. */
export function Reveal({ block, lessonId }: RevealProps) {
  return (
    <Disclosure
      className="reveal"
      summary={
        <>
          <strong>{LABEL[block.variant]}</strong> <InlineText text={block.question} lessonId={lessonId} />
        </>
      }
    >
      <p>
        <InlineText text={block.answer} lessonId={lessonId} />
      </p>
    </Disclosure>
  );
}
