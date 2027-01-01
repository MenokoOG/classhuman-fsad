import type { Metadata } from "next";
import { BlockList } from "@/components/content/block-list";
import { SiteHeader } from "@/components/shell/site-header";
import { loadCourse } from "@/content/load-course";
import { pageTitle } from "../_parts/page-title";

const page = loadCourse().pages.tested;

export const metadata: Metadata = { title: pageTitle(page) };

/** What was tested and what wasn't, as the page file has it. */
export default function TestedPage() {
  return (
    <>
      <SiteHeader current="tested" />
      <main id="main" className="band tested-band">
        <div className="wrap">
          <h1>{pageTitle(page)}</h1>
          <BlockList blocks={page.blocks} />
        </div>
      </main>
    </>
  );
}
