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
 */
export function CourseLink({ target, lessonId, children }: CourseLinkProps) {
  const href = resolveLink(target, lessonId);
  if (target.kind === "https" || href.startsWith("#")) return <a href={href}>{children}</a>;
  return <Link href={href}>{children}</Link>;
}
