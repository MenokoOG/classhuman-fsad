import type { ProgressIndex } from "./progress-index";
import { PROGRESS_LISTS, type ProgressList, type ProgressState } from "./progress-types";

/**
 * Which saved ids the course has. Ids from an older or newer content version
 * stay in storage, count toward nothing and are left out of a progress file.
 */

export type KnownItems = Readonly<Record<ProgressList, ReadonlySet<string>>>;

/** The ids the course has, by the list each belongs in, in course order. */
export function knownItems(index: ProgressIndex): KnownItems {
  return {
    completedLessons: new Set(index.lessons.map((lesson) => lesson.id)),
    doneSteps: new Set(index.lessons.flatMap((lesson) => lesson.stepIds)),
    metCriteria: new Set(index.lessons.flatMap((lesson) => lesson.criterionIds)),
  };
}

/**
 * The ids in a state that the course does not have in that list, sorted by
 * code unit, each once. An empty list means every id is known.
 */
export function findUnknownItems(state: ProgressState, index: ProgressIndex): string[] {
  const known = knownItems(index);
  const unknown = new Set<string>();
  for (const list of PROGRESS_LISTS) {
    for (const id of state[list]) {
      if (!known[list].has(id)) unknown.add(id);
    }
  }
  return [...unknown].sort();
}

/** The same state without the ids the course does not have. This is what a progress file carries. */
export function keepKnownItems(state: ProgressState, index: ProgressIndex): ProgressState {
  const known = knownItems(index);
  return {
    ...state,
    completedLessons: state.completedLessons.filter((id) => known.completedLessons.has(id)),
    doneSteps: state.doneSteps.filter((id) => known.doneSteps.has(id)),
    metCriteria: state.metCriteria.filter((id) => known.metCriteria.has(id)),
  };
}
