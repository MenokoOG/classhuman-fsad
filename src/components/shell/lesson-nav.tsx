import Link from "next/link";
import type { Stage } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { lessonPath } from "@/lib/routes";
import { DoneMark } from "./done-mark";

interface LessonNavProps {
  /** The course's stages, in order. Every lesson of each gets a link. */
  readonly stages: readonly Stage[];
  /** The lesson the page shows. Left out on a stage page. */
  readonly current?: string;
}

/**
 * The lesson strip: 1 link per lesson, in course order, each in its stage's
 * color. It scrolls sideways and never wraps. A done lesson gets a check mark.
 *
 * The links aren't fetched ahead. 65 of them sit on every lesson page, and the
 * reader follows 1.
 */
export function LessonNav({ stages, current }: LessonNavProps) {
  return (
    <nav className="lesson-nav" aria-label="Lessons">
      <ol className="lesson-nav-list">
        {stages.flatMap((stage) =>
          stage.lessons.map((lesson) => {
            const words = `${lesson.badge} ${lesson.navLabel}`;
            return (
              <li key={lesson.id} className={stageClass(stage.id)}>
                <Link href={lessonPath(lesson.id)} prefetch={false} className="lesson-nav-link" aria-current={lesson.id === current ? "page" : undefined}>
                  <DoneMark lessonId={lesson.id} name={words} />
                  <span className="lesson-nav-text" aria-hidden="true">
                    {words}
                  </span>
                </Link>
              </li>
            );
          }),
        )}
      </ol>
    </nav>
  );
}
