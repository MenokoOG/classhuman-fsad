import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/shell/site-header";
import { homePath } from "@/lib/routes";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

/** What the service worker shows when a page is asked for offline and it isn't part of the saved course. */
export default function OfflinePage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="band">
        <div className="wrap">
          <h1>You are offline</h1>
          <p>This page is not saved on this device. Every lesson and your progress still work offline.</p>
          <ul className="page-links">
            <li>
              <Link href={homePath()}>Go to the course home</Link>
            </li>
          </ul>
        </div>
      </main>
    </>
  );
}
