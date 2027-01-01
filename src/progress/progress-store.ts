import { emptyProgress, PROGRESS_FORMAT_VERSION, PROGRESS_STORAGE_KEY, type ProgressList, type ProgressState } from "./progress-types";
import { toggleItem } from "./toggle-item";
import { validateProgressState } from "./validate-progress-state";

/**
 * Keeps progress in memory and in browser storage under one versioned key.
 * Every read from storage is validated as untrusted input, and nothing is
 * written that the next read would refuse. A save that fails is reported in
 * the snapshot and the state stays in memory, so the student can still export
 * it. That lasts until the next load(): a write from another tab makes this
 * one read storage again, the last write wins, and the unsaved change and its
 * notice go. The store reads, writes and removes only its own key.
 */

export type { ProgressList };

export type StorageFailure = "quota" | "disabled" | "unknown";

/** A stored item longer than this is not parsed, and a state that would be longer is not written. A full 1.0 state is about 8,000 characters. */
export const MAX_STORED_CHARACTERS = 262_144;

export interface ProgressSnapshot {
  readonly state: ProgressState;
  /** Why the state is not in storage. Null when it is, or when nothing was written yet. */
  readonly saveFailure: StorageFailure | null;
  /** True when storage held something that is not valid progress for this course. */
  readonly unreadable: boolean;
}

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface ProgressStoreOptions {
  readonly courseId: string;
  readonly courseVersion: string;
  /** Returns the storage area. May throw or return null where storage is turned off. */
  readonly getStorage: () => StorageLike | null;
}

export interface ProgressStore {
  snapshot(): ProgressSnapshot;
  subscribe(listener: () => void): () => void;
  /** Read storage again. Called at start and when another tab writes. */
  load(): void;
  /** Tick or untick one box. A call that changes nothing writes nothing. Throws a RangeError for an id that could not be read back. */
  setItem(list: ProgressList, id: string, done: boolean): void;
  /** Swap in a whole state, for example from an imported file. Only its 3 lists are used. Throws a RangeError for a state that could not be read back. */
  replace(state: ProgressState): void;
  /** Remove this site's progress key and start empty. */
  reset(): void;
}

function classify(error: unknown): StorageFailure {
  const name = error instanceof Error ? error.name : "";
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED") return "quota";
  if (name === "SecurityError") return "disabled";
  return "unknown";
}

/** The stored string as progress for this course, or null when it can't be trusted. */
function readStored(raw: string, courseId: string): ProgressState | null {
  if (raw.length > MAX_STORED_CHARACTERS) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Not JSON. The caller reports it to the reader as unreadable.
    return null;
  }
  const checked = validateProgressState(parsed);
  return checked.ok && checked.state.courseId === courseId ? checked.state : null;
}

export function createProgressStore(options: ProgressStoreOptions): ProgressStore {
  const { courseId, courseVersion } = options;
  // A store whose own course id or version fails the check could never read back what it saves.
  const own = validateProgressState(emptyProgress(courseId, courseVersion));
  if (!own.ok) throw new RangeError(`A progress store can't be made for this course: ${own.problem}`);
  const listeners = new Set<() => void>();
  let current: ProgressSnapshot = { state: own.state, saveFailure: null, unreadable: false };

  const publish = (next: ProgressSnapshot): void => {
    current = next;
    for (const listener of listeners) listener();
  };

  /** Run one storage call. Returns the failure, or null when it worked. */
  const withStorage = (action: (storage: StorageLike) => void): StorageFailure | null => {
    try {
      const storage = options.getStorage();
      if (!storage) return "disabled";
      action(storage);
      return null;
    } catch (error) {
      return classify(error);
    }
  };

  /** Write the 3 lists under this store's own course and version. Only the 6 fields are written, and only a state load() would accept. */
  const save = (state: ProgressState): void => {
    const { completedLessons, doneSteps, metCriteria } = state;
    const checked = validateProgressState({ formatVersion: PROGRESS_FORMAT_VERSION, courseId, courseVersion, completedLessons, doneSteps, metCriteria });
    if (!checked.ok) throw new RangeError(`Progress that could not be read back is not saved: ${checked.problem}`);
    const text = JSON.stringify(checked.state);
    // Valid lists can still add up to more than load() reads. That is a failed save, and storage keeps what it had.
    const saveFailure = text.length > MAX_STORED_CHARACTERS ? "quota" : withStorage((storage) => storage.setItem(PROGRESS_STORAGE_KEY, text));
    publish({ state: checked.state, saveFailure, unreadable: false });
  };

  const load = (): void => {
    let raw: string | null = null;
    const failure = withStorage((storage) => {
      raw = storage.getItem(PROGRESS_STORAGE_KEY);
    });
    // Storage cannot be read: keep what is in memory and say so.
    if (failure !== null) return publish({ ...current, saveFailure: failure });
    if (raw === null) return publish({ state: emptyProgress(courseId, courseVersion), saveFailure: null, unreadable: false });
    const state = readStored(raw, courseId);
    // Nothing invalid is used. The stored item stays until the next change, a reset or an import writes over it.
    if (state === null) return publish({ state: emptyProgress(courseId, courseVersion), saveFailure: null, unreadable: true });
    publish({ state, saveFailure: null, unreadable: false });
  };

  return {
    snapshot: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load,
    setItem(list, id, done) {
      const next = toggleItem(current.state, list, id, done);
      if (next !== current.state) save(next);
    },
    replace: save,
    reset() {
      const saveFailure = withStorage((storage) => storage.removeItem(PROGRESS_STORAGE_KEY));
      publish({ state: emptyProgress(courseId, courseVersion), saveFailure, unreadable: false });
    },
  };
}
