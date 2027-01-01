import { BoxCount } from "@/components/progress/box-count";
import { LessonDoneBox } from "@/components/progress/lesson-done-box";
import type { Lesson } from "@/content/types";
import { stageClass } from "@/design/stage-class";

/**
 * The top of a lesson page, in the stage's fill color: badge, tag, title, how
 * many boxes are ticked and the lesson's own "Done" box. It spans the page,
 * so it goes outside any `wrap`. The title is the page's one `h1`.
 */
export function LessonHeader({ lesson }: { readonly lesson: Pick<Lesson, "id" | "stageId" | "badge" | "badgeSmall" | "tag" | "title"> }) {
  return (
    <header className={`lesson-head ${stageClass(lesson.stageId)}`}>
      <div className="wrap lesson-head-row">
        <span className={lesson.badgeSmall ? "lesson-badge lesson-badge-small" : "lesson-badge"}>{lesson.badge}</span>
        <div>
          <p className="lesson-tag">{lesson.tag}</p>
          <h1>{lesson.title}</h1>
          <BoxCount lessonId={lesson.id} />
        </div>
        <LessonDoneBox lessonId={lesson.id} />
      </div>
    </header>
  );
}
