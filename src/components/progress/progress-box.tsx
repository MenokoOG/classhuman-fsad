"use client";

import { useState, type ReactNode } from "react";
import { useProgress, useProgressReady, useProgressStore } from "@/components/providers/progress-provider";
import { errorCode, logBoundaryError } from "@/lib/log-boundary-error";
import type { ProgressList } from "@/progress/progress-types";
import { ProgressGuard } from "./progress-guard";

interface ProgressBoxProps {
  /** The list the tick is saved in. */
  readonly list: ProgressList;
  /** The lesson, step or criterion id. The checkbox gets the id `box-<itemId>`. */
  readonly itemId: string;
  readonly className: string;
  /** The visible label. */
  readonly children: ReactNode;
  /** True when the label is course text, which must stay readable if the box fails. */
  readonly keepLabel?: boolean;
}

function Box({ list, itemId, className, children }: ProgressBoxProps) {
  const store = useProgressStore();
  const ready = useProgressReady();
  const ticked = useProgress().state[list].includes(itemId);
  const [refused, setRefused] = useState(false);
  const boxId = `box-${itemId}`;

  const change = (done: boolean): void => {
    try {
      store.setItem(list, itemId, done);
      setRefused(false);
    } catch (error) {
      // The store refuses a tick it could not read back. The reader is told, and the log gets a code without the id.
      logBoundaryError("progress", `TICK_${errorCode(error)}`);
      setRefused(true);
    }
  };

  return (
    <>
      <label className={className} htmlFor={boxId}>
        <input type="checkbox" id={boxId} checked={ticked} disabled={!ready} onChange={(event) => change(event.target.checked)} />
        <span>{children}</span>
      </label>
      {refused ? (
        <p role="alert" className="notice">
          This box could not be saved, so it is not ticked.
        </p>
      ) : null}
    </>
  );
}

/**
 * One checkbox that ticks one saved item. It renders unticked on the server
 * and until the browser has read storage. A change is saved at once.
 *
 * In the HTML the build writes, the box is off. It comes on when the page's
 * scripts run it. A tick made before that would be saved nowhere and would
 * vanish, so it can't be made.
 *
 * A fault inside the box stays in the box. The label's words, which may be
 * course text, stay on the page.
 */
export function ProgressBox(props: ProgressBoxProps) {
  return (
    <ProgressGuard what="This box" keep={props.keepLabel ? <p>{props.children}</p> : undefined}>
      <Box {...props} />
    </ProgressGuard>
  );
}
