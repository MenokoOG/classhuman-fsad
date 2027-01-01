import Link from "next/link";
import { aboutPath, examMapsPath, finderPath, homePath, howItWorksPath, progressPath, testedPath } from "@/lib/routes";
import { SITE_NAME } from "@/lib/site-config";

/** The pages the header links, by the name a route passes to say "the reader is here". */
export type SitePage = "exam-maps" | "finder" | "tested" | "about" | "how-it-works" | "progress";

interface PageLink {
  readonly label: string;
  readonly href: string;
  /** Null for the path, which is a part of the home page and never the current page. */
  readonly page: SitePage | null;
}

/** The first 5 labels are the course's own. The last 2 pages are this site's. */
const PAGE_LINKS: readonly PageLink[] = [
  { label: "Path", href: `${homePath()}#path`, page: null },
  { label: "Exam map", href: examMapsPath(), page: "exam-maps" },
  { label: "Find a topic", href: finderPath(), page: "finder" },
  { label: "Tested", href: testedPath(), page: "tested" },
  { label: "About", href: aboutPath(), page: "about" },
  { label: "How it works", href: howItWorksPath(), page: "how-it-works" },
  { label: "Progress", href: progressPath(), page: "progress" },
];

/** The top bar: the site name as a link home, and the page links. */
export function SiteHeader({ current }: { readonly current?: SitePage }) {
  return (
    <header className="site-header">
      <nav className="wrap site-nav" aria-label="Site">
        <Link href={homePath()} className="site-name">
          {SITE_NAME}
        </Link>
        <ul className="site-links">
          {PAGE_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} aria-current={link.page !== null && link.page === current ? "page" : undefined}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
