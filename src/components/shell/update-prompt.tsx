"use client";

import { useOffline } from "@/components/providers/offline-provider";

/**
 * Tells the reader a new version is waiting and lets them choose when to
 * switch. Files are never swapped under an open page. Progress is already
 * saved, so nothing is lost by the reload.
 */
export function UpdatePrompt() {
  const { updateReady, applyUpdate } = useOffline();
  return (
    <div role="status" className="update-prompt">
      {updateReady ? (
        <p>
          A new version of the course is ready. Your saved progress stays.{" "}
          <button type="button" onClick={applyUpdate}>
            Reload to update
          </button>
        </p>
      ) : null}
    </div>
  );
}
