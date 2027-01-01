"use client";

import { useEffect, useRef, useState } from "react";
import { useCourseIndex, useProgress, useProgressStore } from "@/components/providers/progress-provider";
import { isEmptyProgress } from "@/progress/progress-types";
import { progressWords } from "./progress-words";

type View = "idle" | "asking" | "cancelled" | "removed" | "not-removed";

const MESSAGES: Readonly<Record<View, string>> = {
  idle: "",
  asking: "",
  cancelled: "",
  removed: "Progress removed from this browser.",
  "not-removed": "Progress is cleared for this visit, but the saved copy could not be removed from this browser.",
};

/**
 * Clears the progress in this browser, after a confirm step. Only this
 * site's own progress item is removed. Saved progress that could not be read
 * can be removed too.
 */
export function ProgressReset() {
  const store = useProgressStore();
  const { course } = useCourseIndex();
  const { state, unreadable } = useProgress();
  const [view, setView] = useState<View>("idle");
  const trigger = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  // Focus follows the step: into the question, back to the button on Cancel, and to the result once the button is off.
  useEffect(() => {
    if (view === "asking") confirm.current?.focus();
    else if (view === "cancelled") trigger.current?.focus();
    else if (view !== "idle") status.current?.focus();
  }, [view]);

  // A result line is about the state it left. Once progress changes again, by an import, a tick
  // or another tab, the line would stand beside a state it doesn't describe, so it goes.
  useEffect(() => store.subscribe(() => setView((now) => (now === "removed" || now === "not-removed" ? "idle" : now))), [store]);

  const remove = (): void => {
    store.reset();
    setView(store.snapshot().saveFailure === null ? "removed" : "not-removed");
  };

  return (
    <>
      <p>
        <button
          ref={trigger}
          type="button"
          className="progress-button"
          disabled={view === "asking" || (isEmptyProgress(state) && !unreadable)}
          onClick={() => setView("asking")}
        >
          Reset progress
        </button>
      </p>
      {view === "asking" ? (
        <div ref={confirm} tabIndex={-1} role="group" aria-labelledby="reset-confirm" className="confirm">
          <h3 id="reset-confirm">Remove all progress from this browser?</h3>
          <p>That is {progressWords(state, course)}. Download a progress file first if you want to keep them.</p>
          <p className="button-row">
            <button type="button" className="progress-button" onClick={remove}>
              Remove my progress
            </button>
            <button type="button" className="progress-button quiet" onClick={() => setView("cancelled")}>
              Cancel
            </button>
          </p>
        </div>
      ) : null}
      <p ref={status} tabIndex={-1} role="status" className={view === "not-removed" ? "notice" : undefined}>
        {MESSAGES[view]}
      </p>
    </>
  );
}
