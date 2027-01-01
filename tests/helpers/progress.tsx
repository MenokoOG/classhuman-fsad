import { act, type ReactNode } from "react";
import { ProgressProvider } from "@/components/providers/progress-provider";
import type { ProgressIndex } from "@/progress/progress-index";
import { createProgressStore, type ProgressStore } from "@/progress/progress-store";
import type { ProgressState } from "@/progress/progress-types";
import { MemoryStorage } from "../fixtures/memory-storage";
import { COURSE } from "../fixtures/progress-samples";

/** The app version every test provider passes down. */
export const APP_VERSION = "0.1.0";

/** A store over a MemoryStorage, for the fixture course unless another is given. Pass null for a browser with storage turned off. */
export function makeStore(storage: MemoryStorage | null = new MemoryStorage(), course: ProgressIndex = COURSE): ProgressStore {
  return createProgressStore({ courseId: course.id, courseVersion: course.version, getStorage: () => storage });
}

/**
 * A store whose progress throws the moment a component reads it, as a fault in
 * progress code would. The error's words name a step, so a test can check that
 * they reach neither the page nor the log.
 */
export function brokenStore(): ProgressStore {
  const state = new Proxy({} as ProgressState, {
    get() {
      throw new RangeError("step m1-s1 was ticked");
    },
  });
  const snapshot = { state, saveFailure: null, unreadable: false } as const;
  return { ...makeStore(), snapshot: () => snapshot, load: () => undefined };
}

interface WithProgressProps {
  readonly children: ReactNode;
  readonly store?: ProgressStore;
  readonly course?: ProgressIndex;
}

/** A ProgressProvider over the fixture course and a store that touches no real storage. */
export function WithProgress({ children, store, course = COURSE }: WithProgressProps) {
  return (
    <ProgressProvider course={course} appVersion={APP_VERSION} store={store ?? makeStore(new MemoryStorage(), course)}>
      {children}
    </ProgressProvider>
  );
}

/** Let promises and effects finish, until the check stops throwing. Gives up after about a second. */
export async function waitFor(check: () => void): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      check();
      return;
    } catch (error) {
      lastError = error;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
  }
  throw lastError;
}
