"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useTrainerNotes } from "@/components/providers/trainer-notes-provider";

interface DisclosureProps {
  readonly className: string;
  readonly summary: ReactNode;
  readonly children: ReactNode;
}

/**
 * A native `details`, so it works with no JavaScript. When trainer notes are
 * on at load, or are switched on, it opens. That is all this component does
 * to it: the reader can close it again, and switching the notes off closes
 * nothing.
 */
export function Disclosure({ className, summary, children }: DisclosureProps) {
  const details = useRef<HTMLDetailsElement>(null);
  const { on } = useTrainerNotes();

  useEffect(() => {
    if (on && details.current) details.current.open = true;
  }, [on]);

  return (
    <details ref={details} className={className}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
