import { sortProgress, type ProgressList, type ProgressState } from "./progress-types";
import { isItemId, MAX_LIST_ITEMS } from "./validate-progress-state";

/**
 * Tick or untick one box. Returns a new state with the list sorted, or the
 * same state object when nothing changes, so a caller can tell by identity
 * and skip the write. The input is never changed.
 *
 * Throws a RangeError for a tick the validator would reject on the next
 * read: an id that is not a slug of at most 64 characters, or a list that is
 * already full. Saving one would make all saved progress unreadable.
 */
export function toggleItem(state: ProgressState, list: ProgressList, id: string, done: boolean): ProgressState {
  const ids = state[list];
  if (ids.includes(id) === done) return state;
  if (!done) return { ...state, [list]: ids.filter((other) => other !== id) };
  if (!isItemId(id)) throw new RangeError(`An id in ${list} must be a lowercase slug of at most 64 characters`);
  if (ids.length >= MAX_LIST_ITEMS) throw new RangeError(`${list} can't hold more than ${MAX_LIST_ITEMS} items`);
  return sortProgress({ ...state, [list]: [...ids, id] });
}
