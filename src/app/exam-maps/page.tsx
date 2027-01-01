import type { Metadata } from "next";
import { SiteHeader } from "@/components/shell/site-header";
import { loadCourse } from "@/content/load-course";
import { ExamSections } from "../_parts/exam-sections";
import { pageTitle } from "../_parts/page-title";

const page = loadCourse().pages["exam-maps"];

export const metadata: Metadata = { title: pageTitle(page) };

/**
 * The one place an exam is tied to a stage color: each exam's section takes
 * the color of the relay that teaches its cloud. The keys are the anchors the
 * page file gives its 3 exam headings.
 */
const EXAM_STAGES: Readonly<Record<string, string>> = {
  "exam-aws": "north-relay",
  "exam-ms": "east-relay",
  "exam-google": "west-relay",
};

/** Where each exam topic is taught: 3 exams, 1 table each, as the page file has them. */
export default function ExamMapsPage() {
  return (
    <>
      <SiteHeader current="exam-maps" />
      <main id="main" className="band">
        <div className="wrap">
          <h1>{pageTitle(page)}</h1>
          <ExamSections blocks={page.blocks} stages={EXAM_STAGES} file={page.file} />
        </div>
      </main>
    </>
  );
}
