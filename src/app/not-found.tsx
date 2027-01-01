import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/shell/site-header";
import { homePath } from "@/lib/routes";

export const metadata: Metadata = { title: "Page not found" };

/** What an address the course doesn't have shows: where the reader is not, and 2 ways back in. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="band">
        <div className="wrap">
          <h1>Page not found</h1>
          <p>That page isn&apos;t part of the course.</p>
          <ul className="page-links">
            <li>
              <Link href={homePath()}>Go to the course home</Link>
            </li>
            <li>
              <Link href={`${homePath()}#path`}>See the path and its lessons</Link>
            </li>
          </ul>
        </div>
      </main>
    </>
  );
}
