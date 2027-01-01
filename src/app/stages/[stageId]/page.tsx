import type { Metadata } from "next";
import Link from "next/link";
import { InlineText } from "@/components/content/inline-text";
import { BoxCount } from "@/components/progress/box-count";
import { StageCount } from "@/components/progress/stage-count";
import { DoneMark } from "@/components/shell/done-mark";
import { LessonNav } from "@/components/shell/lesson-nav";
import { SiteHeader } from "@/components/shell/site-header";
import { UnitErrorBoundary } from "@/components/shell/unit-error-boundary";
import { courseIndex } from "@/content/course-index";
import { loadCourse } from "@/content/load-course";
import type { Stage } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { lessonPath, stagePath } from "@/lib/routes";
import { Pager, type PagerEnd } from "../../_parts/pager";

interface Params {
  readonly stageId: string;
}

/** Any id that isn't a stage's is a 404. */
export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  return loadCourse().stages.map((stage) => ({ stageId: stage.id }));
}

export async function generateMetadata({ params }: { readonly params: Promise<Params> }): Promise<Metadata> {
  return { title: courseIndex(loadCourse()).getStage((await params).stageId).title };
}

const pagerEnd = (stage: Stage | undefined): PagerEnd | null => (stage ? { href: stagePath(stage.id), name: stage.title } : null);

/**
 * One stage: what it is, what you can do after it and what to show, then its
 * lessons in order with how far along each one is. The 2 bold labels are the
 * course's own, as the home page's stage cards have them.
 *
 * @throws NotFoundError for a stage the course doesn't have. That fails the build.
 */
export default async function StagePage({ params }: { readonly params: Promise<Params> }) {
  const { stageId } = await params;
  const course = loadCourse();
  const stage = courseIndex(course).getStage(stageId);
  const at = course.stages.indexOf(stage);

  return (
    <>
      <SiteHeader />
      <LessonNav stages={course.stages} />
      <main id="main" className={`course-stage ${stageClass(stage.id)}`}>
        <header className="course-stage-top">
          <div className="wrap">
            <p className="course-stage-subject">{stage.subject}</p>
            <h1>{stage.title}</h1>
            <p className="course-stage-label">{stage.label}</p>
          </div>
        </header>
        <div className="band">
          <div className="wrap">
            <div className="course-stage-facts">
              <p>
                <InlineText text={stage.blurb} />
              </p>
              <p>
                <strong>After this you can:</strong> <InlineText text={stage.afterThis} />
              </p>
              <p>
                <strong>Show your lead:</strong> <InlineText text={stage.showYourLead} />
              </p>
            </div>
            <h2>Lessons</h2>
            <UnitErrorBoundary unit="progress">
              <StageCount stageId={stage.id} />
            </UnitErrorBoundary>
            <ol className="lesson-rows">
              {stage.lessons.map((lesson) => (
                <li key={lesson.id} className="lesson-row">
                  <Link className="lesson-row-link" href={lessonPath(lesson.id)}>
                    <DoneMark lessonId={lesson.id} name={`Lesson ${lesson.badge}, ${lesson.title}`} />
                    <span className={lesson.badgeSmall ? "lesson-row-badge lesson-row-badge-small" : "lesson-row-badge"} aria-hidden="true">
                      {lesson.badge}
                    </span>
                    <span className="lesson-row-title" aria-hidden="true">
                      {lesson.title}
                    </span>
                  </Link>
                  <p className="lesson-row-lede">
                    <InlineText text={lesson.lede} />
                  </p>
                  <BoxCount lessonId={lesson.id} />
                </li>
              ))}
            </ol>
            <Pager label="Stages before and after" what="stage" previous={pagerEnd(course.stages[at - 1])} next={pagerEnd(course.stages[at + 1])} />
          </div>
        </div>
      </main>
    </>
  );
}
