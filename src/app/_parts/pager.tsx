import Link from "next/link";

/** One end of a pager: where it leads and what that place is called. */
export interface PagerEnd {
  readonly href: string;
  readonly name: string;
}

interface PagerProps {
  /** What the nav is called for a screen reader. */
  readonly label: string;
  /** What the links step through: "lesson" gives "Previous lesson" and "Next lesson". */
  readonly what: string;
  readonly previous: PagerEnd | null;
  readonly next: PagerEnd | null;
}

/**
 * The 2 links at the foot of a page: the one before and the one after. An
 * end with nowhere to go has no link, and with neither there is no nav.
 */
export function Pager({ label, what, previous, next }: PagerProps) {
  if (!previous && !next) return null;
  return (
    <nav className="pager" aria-label={label}>
      {previous ? (
        <Link className="pager-link" href={previous.href}>
          <span className="pager-way">Previous {what}</span> <span className="pager-name">{previous.name}</span>
        </Link>
      ) : null}
      {next ? (
        <Link className="pager-link pager-next" href={next.href}>
          <span className="pager-way">Next {what}</span> <span className="pager-name">{next.name}</span>
        </Link>
      ) : null}
    </nav>
  );
}
