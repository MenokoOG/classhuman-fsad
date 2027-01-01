import Link from "next/link";
import { aboutPath } from "@/lib/routes";
import { OfflineStatus } from "./offline-status";
import { TrainerNotesToggle } from "./trainer-notes-toggle";
import { UnitErrorBoundary } from "./unit-error-boundary";

/** The 2 lines are the about page's own, word for word. A test reads them back from the content. */
export const COPYRIGHT_LINE = "Copyright 2026 classHuman AI LLC.";
export const LICENSE_LINE = "Code and course content are licensed under the Apache License, Version 2.0.";

/**
 * The foot of every page: the copyright and license lines, a link to the
 * about page, the offline status and the trainer notes switch. The note about
 * the companies the course names stays whole on the about page.
 *
 * It must sit inside the offline and trainer notes providers.
 */
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap site-footer-parts">
        <div>
          <p>{COPYRIGHT_LINE}</p>
          <p>{LICENSE_LINE}</p>
          <p>
            <Link href={aboutPath()}>About this course and the companies it names</Link>
          </p>
        </div>
        <div>
          <UnitErrorBoundary unit="offline">
            <OfflineStatus />
          </UnitErrorBoundary>
          <UnitErrorBoundary unit="trainer-notes">
            <TrainerNotesToggle />
          </UnitErrorBoundary>
        </div>
      </div>
    </footer>
  );
}
