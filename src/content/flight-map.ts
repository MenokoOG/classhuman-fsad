import { courseIndex } from "./course-index.ts";
import type { Course } from "./types.ts";

/** One lesson on the flight map. */
export interface FlightStop {
  readonly lessonId: string;
  readonly badge: string;
  readonly badgeSmall: boolean;
  readonly short: string;
  readonly stageId: string;
}

export interface FlightRow { readonly title: string; readonly stops: readonly FlightStop[] }

/**
 * The flight map's rows (spec 6.3). Each row of the `:::map` block in
 * course.md becomes 1 row, and its stops are its stages' lessons in course
 * order. Nothing is kept by hand: the badges and labels come from the lesson headers.
 *
 * @throws NotFoundError when a row names a stage the course doesn't have.
 */
export function flightMap(course: Course): FlightRow[] {
  const { getStage } = courseIndex(course);
  return course.mapRows.map((row) => ({
    title: row.title,
    stops: row.stageIds.flatMap((stageId) =>
      getStage(stageId).lessons.map((lesson) => ({ lessonId: lesson.id, badge: lesson.badge, badgeSmall: lesson.badgeSmall, short: lesson.short, stageId })),
    ),
  }));
}
