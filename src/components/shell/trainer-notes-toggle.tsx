"use client";

import { useTrainerNotes } from "@/components/providers/trainer-notes-provider";

/**
 * The trainer notes switch. When it's on, every reveal and every "If it
 * fails" opens as a page loads. Nothing is hidden from a student when it's off.
 */
export function TrainerNotesToggle() {
  const { on, toggle } = useTrainerNotes();
  return (
    <button type="button" className="notes-toggle" aria-pressed={on} onClick={toggle}>
      Trainer notes: {on ? "on" : "off"}
    </button>
  );
}
