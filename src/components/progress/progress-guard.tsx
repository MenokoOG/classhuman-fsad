"use client";

import { Component, type ReactNode } from "react";
import { errorCode, logBoundaryError } from "@/lib/log-boundary-error";

interface Props {
  /** What stopped, to open the message: "This box", "The box count". */
  readonly what: string;
  /** True where the part sits inside a paragraph, so the message has to be a span. */
  readonly inline?: boolean;
  /** Course text the part carries, such as a criterion's words. It stays on the page when the part fails. */
  readonly keep?: ReactNode;
  readonly children: ReactNode;
}

/**
 * Keeps a fault in one progress part in that part's own place. A box or a
 * count sits in the middle of a lesson, so a fault in it must never take the
 * lesson text with it. The part shows 1 line in its place, and the log gets
 * the unit, the route and an error code, never the error's words.
 *
 * Every box and count of this folder wraps itself in one, so no page that
 * uses them can leave it out.
 */
export class ProgressGuard extends Component<Props, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    logBoundaryError("progress", errorCode(error));
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const Message = this.props.inline ? "span" : "p";
    return (
      <>
        {this.props.keep}
        <Message role="alert" className="notice">
          {this.props.what} stopped working. Reload the page to try again.
        </Message>
      </>
    );
  }
}
