import type { Lesson } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { BlockList } from "./block-list";
import { InlineText } from "./inline-text";

/**
 * The 2 columns of a lesson: what it teaches, opened by the lede, then what
 * to do. On a narrow screen they are 1 column in that order.
 */
export function LessonBody({ lesson }: { readonly lesson: Pick<Lesson, "id" | "stageId" | "lede" | "teach" | "steps" | "files"> }) {
  return (
    <div className={`lesson-cols ${stageClass(lesson.stageId)}`}>
      <div className="teach">
        <p className="lede">
          <InlineText text={lesson.lede} lessonId={lesson.id} />
        </p>
        <BlockList blocks={lesson.teach} lesson={lesson} />
      </div>
      <div className="steps">
        <BlockList blocks={lesson.steps} lesson={lesson} />
      </div>
    </div>
  );
}
