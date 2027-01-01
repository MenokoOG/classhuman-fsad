"use client";

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createStoredFlag, type StoredFlag } from "@/lib/stored-flag";

/** The preference's own storage key. It is not part of progress. */
export const TRAINER_NOTES_KEY = "classhuman-fsad:trainer-notes:v1";

export interface TrainerNotes {
  readonly on: boolean;
  readonly toggle: () => void;
}

const TrainerNotesContext = createContext<TrainerNotes | null>(null);

interface TrainerNotesProviderProps {
  readonly children: ReactNode;
  /** Tests pass a flag. The app makes one over localStorage. */
  readonly flag?: StoredFlag;
}

/**
 * Holds the trainer notes switch for the whole site and remembers it in this
 * browser. Notes are off until the reader turns them on. It adds no element
 * of its own: nothing is hidden by a class, so readers of the switch ask
 * `useTrainerNotes()`.
 */
export function TrainerNotesProvider({ children, flag }: TrainerNotesProviderProps) {
  const [stored] = useState(() => flag ?? createStoredFlag(TRAINER_NOTES_KEY, () => window.localStorage));
  const on = useSyncExternalStore(stored.subscribe, stored.get, () => false);

  useEffect(() => {
    stored.load();
    // Other sites share this origin's storage. Only this key, or a cleared storage, is a reason to read again.
    const onStorage = (event: StorageEvent): void => {
      if (event.key === TRAINER_NOTES_KEY || event.key === null) stored.load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [stored]);

  const value = useMemo<TrainerNotes>(() => ({ on, toggle: () => stored.set(!stored.get()) }), [on, stored]);
  return <TrainerNotesContext.Provider value={value}>{children}</TrainerNotesContext.Provider>;
}

/** Whether trainer notes are on, and the way to switch them. */
export function useTrainerNotes(): TrainerNotes {
  const notes = useContext(TrainerNotesContext);
  if (!notes) throw new Error("Trainer notes components must be inside TrainerNotesProvider");
  return notes;
}
