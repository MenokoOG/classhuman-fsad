import type { NoteBlock } from "@/content/types";
import { CodeBox } from "./code-box";
import { InlineText } from "./inline-text";

interface NoteBoxProps {
  readonly block: NoteBlock;
  readonly lessonId?: string;
}

const NOTE_CLASS: Readonly<Record<NoteBlock["variant"], string>> = {
  plain: "note",
  warn: "note note-warn",
  pause: "note note-pause",
};

/** A titled note: a tip, a warning or a good place to stop. It may end with 1 command. */
export function NoteBox({ block, lessonId }: NoteBoxProps) {
  return (
    <div className={NOTE_CLASS[block.variant]} role="note">
      <strong className="note-title">{block.title}</strong>
      <p>
        <InlineText text={block.text} lessonId={lessonId} />
      </p>
      {block.command ? <CodeBox caption={block.command.lang} code={block.command.code} lang={block.command.lang} command /> : null}
    </div>
  );
}
