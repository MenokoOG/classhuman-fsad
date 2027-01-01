"use client";

import { useCourseIndex, useProgress } from "@/components/providers/progress-provider";
import { stageClass } from "@/design/stage-class";
import { countCourseLessons } from "@/progress/count-progress";
import { ProgressGuard } from "./progress-guard";

function Count() {
  const { course } = useCourseIndex();
  const { state } = useProgress();
  const done = new Set(state.completedLessons);
  const count = countCourseLessons(state, course);
  return (
    <>
      <div className="course-bar" aria-hidden="true">
        {course.lessons.map((lesson) => (
          <span key={lesson.id} className={done.has(lesson.id) ? `${stageClass(lesson.stageId)} on` : stageClass(lesson.stageId)} />
        ))}
      </div>
      <p className="course-count">{`${count.done} of ${count.total} lessons done`}</p>
    </>
  );
}

/**
 * "N of M lessons done" for the whole course, under a bar with 1 segment per
 * lesson in its stage's color. The sentence says what the bar shows, so the
 * bar is hidden from screen readers.
 */
export function CourseCount() {
  return (
    <ProgressGuard what="The lesson count">
      <Count />
    </ProgressGuard>
  );
}
