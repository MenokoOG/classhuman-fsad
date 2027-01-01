"use client";

import { usePathname } from "next/navigation";
import { Component, type ReactNode } from "react";
import { errorCode, logBoundaryError, type BoundaryUnit } from "@/lib/log-boundary-error";

const WHAT_FAILED: Readonly<Record<BoundaryUnit, string>> = {
  content: "This page",
  progress: "The progress display",
  "progress-file": "The progress file tools",
  offline: "The offline status",
  "trainer-notes": "The trainer notes switch",
};

interface Props {
  readonly unit: BoundaryUnit;
  /**
   * Shown in place of the message, for a part that sits where a block can't:
   * inside a link or a line of text. The failure is still logged.
   */
  readonly fallback?: ReactNode;
  readonly children: ReactNode;
}

class Boundary extends Component<Props & { readonly route: string | null }, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    logBoundaryError(this.props.unit, errorCode(error));
  }

  override componentDidUpdate(previous: { readonly route: string | null }): void {
    // The layout keeps this boundary when the reader follows a link inside the site. Without this,
    // one fault would show the message on every page after it, until a reload.
    if (this.state.failed && previous.route !== this.props.route) this.setState({ failed: false });
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    const message = (
      <div role="alert" className="unit-failure">
        <p>{WHAT_FAILED[this.props.unit]} stopped working. The rest of the course still works. Reload the page to try again.</p>
      </div>
    );
    // The content unit is a whole page, its own `main` included. The message takes that place, so the skip link still lands.
    return this.props.unit === "content" ? (
      <main id="main" className="wrap">
        {message}
      </main>
    ) : (
      message
    );
  }
}

/**
 * One unit's safety net. When something inside it throws, it shows what
 * stopped and logs the unit, route and error code. The rest of the page
 * keeps working. It never shows stale or made-up content in place of the failure.
 *
 * A move to another page is a fresh try: the message goes, and the new page is drawn.
 */
export function UnitErrorBoundary({ unit, fallback, children }: Props) {
  return (
    <Boundary unit={unit} fallback={fallback} route={usePathname()}>
      {children}
    </Boundary>
  );
}
