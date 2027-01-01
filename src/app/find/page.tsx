import type { Metadata } from "next";
import { InlineText } from "@/components/content/inline-text";
import { ProblemFinder } from "@/components/shell/problem-finder";
import { SiteHeader } from "@/components/shell/site-header";
import { loadCourse } from "@/content/load-course";
import { courseLessons } from "@/content/walk-course";

const course = loadCourse();

export const metadata: Metadata = { title: course.finder.title };

/** The problem finder: pick the situation closest to yours, and get the lessons that answer it. */
export default function FinderPage() {
  const { finder } = course;
  return (
    <>
      <SiteHeader current="finder" />
      <main id="main" className="band finder-band">
        <div className="wrap">
          <h1>{finder.title}</h1>
          <p>
            <InlineText text={finder.intro} />
          </p>
          <ProblemFinder situations={finder.situations} lessons={courseLessons(course)} />
        </div>
      </main>
    </>
  );
}
