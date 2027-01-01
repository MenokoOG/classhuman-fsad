import type { Metadata } from "next";
import { LessonBody } from "@/components/content/lesson-body";
import { LessonHeader } from "@/components/content/lesson-header";
import { ReferenceFiles } from "@/components/content/reference-files";
import { LessonNav } from "@/components/shell/lesson-nav";
import { SiteHeader } from "@/components/shell/site-header";
import { courseIndex } from "@/content/course-index";
import { lessonNeighbors } from "@/content/lesson-neighbors";
import { loadCourse } from "@/content/load-course";
import { courseLessons } from "@/content/walk-course";
import type { Lesson } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { lessonPath } from "@/lib/routes";
import { Pager, type PagerEnd } from "../../_parts/pager";

interface Params {
  readonly lessonId: string;
}

/** Lesson routes are flat: a lesson id is unique across the course. Any other id is a 404. */
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return courseLessons(loadCourse()).map((lesson) => ({ lessonId: lesson.id }));
}

export async function generateMetadata({ params }: { readonly params: Promise<Params> }): Promise<Metadata> {
  return { title: courseIndex(loadCourse()).getLesson((await params).lessonId).title };
}

const pagerEnd = (lesson: Lesson | null): PagerEnd | null => (lesson ? { href: lessonPath(lesson.id), name: `${lesson.badge} ${lesson.title}` } : null);

/**
 * One lesson: the strip of all 65, the header in the stage's color, what the
 * lesson teaches beside what to do, the reference files whole, then the
 * lessons before and after. The page takes its colors from the lesson's stage.
 *
 * @throws NotFoundError for a lesson the course doesn't have. That fails the build.
 */
export default async function LessonPage({ params }: { readonly params: Promise<Params> }) {
  const { lessonId } = await params;
  const course = loadCourse();
  const lesson = courseIndex(course).getLesson(lessonId);
  const { previous, next } = lessonNeighbors(course, lesson.id);

  return (
    <>
      <SiteHeader />
      <LessonNav stages={course.stages} current={lesson.id} />
      <main id="main" className={`lesson-page ${stageClass(lesson.stageId)}`}>
        <LessonHeader lesson={lesson} />
        <div className="band">
          <div className="wrap">
            <LessonBody lesson={lesson} />
            <ReferenceFiles lesson={lesson} />
            <Pager label="Lessons before and after" what="lesson" previous={pagerEnd(previous)} next={pagerEnd(next)} />
          </div>
        </div>
      </main>
    </>
  );
}
