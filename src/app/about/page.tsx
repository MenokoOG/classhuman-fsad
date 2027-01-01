import type { Metadata } from "next";
import { BlockList } from "@/components/content/block-list";
import { SiteHeader } from "@/components/shell/site-header";
import { loadCourse } from "@/content/load-course";
import { pageTitle } from "../_parts/page-title";

const page = loadCourse().pages.about;

export const metadata: Metadata = { title: pageTitle(page) };

/** Who made the course, the copyright and license lines, and the note about the companies it names, whole. */
export default function AboutPage() {
  return (
    <>
      <SiteHeader current="about" />
      <main id="main" className="band about-band">
        <div className="wrap">
          <h1>{pageTitle(page)}</h1>
          <BlockList blocks={page.blocks} />
        </div>
      </main>
    </>
  );
}
