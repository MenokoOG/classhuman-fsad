import Link from "next/link";
import type { ReactNode } from "react";
import { resolveLink } from "@/content/resolve-link";
import type { LinkTarget } from "@/content/types";

interface CourseLinkProps {
  readonly target: LinkTarget;
  /** The lesson the link sits in, when it sits in one. A file of that lesson is linked by its anchor alone. */
  readonly lessonId?: string;
  readonly children: ReactNode;
}

/**
 * One link of the course text. A link to another site, or to an anchor on the
 * page it sits on, is a plain anchor. Every other link is a `next/link`, which
 * adds the base path.
 *
 * A link to another site opens in the same tab and carries `rel="noopener noreferrer"`,
 * so the other site gets no handle on this page and isn't told which page the reader came from.
 */
export function CourseLink({ target, lessonId, children }: CourseLinkProps) {
  const href = resolveLink(target, lessonId);
  if (target.kind === "https") {
    return (
      <a href={href} rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  if (href.startsWith("#")) return <a href={href}>{children}</a>;
  return <Link href={href}>{children}</Link>;
}
