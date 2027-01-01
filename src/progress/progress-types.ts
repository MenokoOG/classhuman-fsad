/**
 * Progress state: what the browser saves and what the progress file carries.
 * The shape is versioned by PROGRESS_FORMAT_VERSION and the storage key, and
 * the 2 move together.
 */

export const PROGRESS_FORMAT_VERSION = 1;

/** One key per format version. The namespace keeps it apart from other sites on the same github.io origin. */
export const PROGRESS_STORAGE_KEY = "classhuman-fsad:progress:v1";

/**
 * The 3 kinds of box, each saved in its own list. They are independent:
 * ticking every step of a lesson does not tick the lesson.
 */
export const PROGRESS_LISTS = ["completedLessons", "doneSteps", "metCriteria"] as const;

export type ProgressList = (typeof PROGRESS_LISTS)[number];

export interface ProgressState {
  readonly formatVersion: typeof PROGRESS_FORMAT_VERSION;
  readonly courseId: string;
  /** Content version when the state was last written. */
  readonly courseVersion: string;
  /** Lesson ids, sorted by code unit, no repeats. */
  readonly completedLessons: readonly string[];
  /** Step ids (`<lessonId>-s<n>`), sorted by code unit, no repeats. */
  readonly doneSteps: readonly string[];
  /** Criterion ids (`<lessonId>-c<n>`), sorted by code unit, no repeats. */
  readonly metCriteria: readonly string[];
}

export function emptyProgress(courseId: string, courseVersion: string): ProgressState {
  return { formatVersion: PROGRESS_FORMAT_VERSION, courseId, courseVersion, completedLessons: [], doneSteps: [], metCriteria: [] };
}

/** True when no box is ticked. */
export function isEmptyProgress(state: ProgressState): boolean {
  return PROGRESS_LISTS.every((list) => state[list].length === 0);
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The same state with each of its 3 lists sorted by code unit. The input is not changed. */
export function sortProgress(state: ProgressState): ProgressState {
  return {
    ...state,
    completedLessons: [...state.completedLessons].sort(byCodeUnit),
    doneSteps: [...state.doneSteps].sort(byCodeUnit),
    metCriteria: [...state.metCriteria].sort(byCodeUnit),
  };
}
