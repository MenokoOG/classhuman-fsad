import Link from "next/link";
import { BlockList } from "@/components/content/block-list";
import { InlineText } from "@/components/content/inline-text";
import { StageCard } from "@/components/content/stage-card";
import { CourseCount } from "@/components/progress/course-count";
import { FlightMap } from "@/components/shell/flight-map";
import { SiteHeader } from "@/components/shell/site-header";
import { UnitErrorBoundary } from "@/components/shell/unit-error-boundary";
import { flightMap } from "@/content/flight-map";
import { loadCourse } from "@/content/load-course";
import { aboutPath, examMapsPath, finderPath, howItWorksPath, progressPath, testedPath } from "@/lib/routes";
import { headingSections } from "./_parts/heading-sections";
import { HomeHero } from "./_parts/home-hero";
import { pageTitle } from "./_parts/page-title";

/**
 * The home page, in the course's own order: the hero, the flight map, the
 * path of 9 stages, the 5 rules, the setup notes, then links to the other
 * pages. Every sentence of the first 5 comes from the content files.
 */
export default function HomePage() {
  const course = loadCourse();
  const { home, pages, finder, stages } = course;
  const first = stages[0]?.lessons[0];
  if (!first) throw new Error("The home page needs a course with a lesson to start at.");
  const otherPages: readonly (readonly [string, string])[] = [
    [pageTitle(pages["exam-maps"]), examMapsPath()],
    [finder.title, finderPath()],
    [pageTitle(pages.tested), testedPath()],
    [pageTitle(pages.about), aboutPath()],
    ["How it works", howItWorksPath()],
    ["Progress", progressPath()],
  ];

  return (
    <>
      <SiteHeader />
      <main id="main">
        <HomeHero home={home} first={first} />

        <section className="band map-band" aria-labelledby="map-title">
          <div className="wrap">
            <h2 id="map-title">{home.mapTitle}</h2>
            <p>{home.mapIntro}</p>
            <FlightMap rows={flightMap(course)} label={home.mapLabel} />
            <UnitErrorBoundary unit="progress">
              <CourseCount />
            </UnitErrorBoundary>
          </div>
        </section>

        <section id="path" className="band" aria-labelledby="path-title">
          <div className="wrap">
            <h2 id="path-title">{home.pathTitle}</h2>
            <p>
              <InlineText text={home.pathIntro} />
            </p>
            <ol className="stages">
              {stages.map((stage) => (
                <li key={stage.id}>
                  <StageCard stage={stage} />
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="rules" className="band rules-band" aria-labelledby="rules-title">
          <div className="wrap">
            <h2 id="rules-title">{pageTitle(pages.laws)}</h2>
            <BlockList blocks={pages.laws.blocks} headingLevel={3} />
          </div>
        </section>

        <section id="setup" className="band setup-band">
          <div className="wrap setup-parts">
            {headingSections(pages.setup.blocks).map((part, at) => (
              <div key={at} className="setup-part">
                <BlockList blocks={part.blocks} />
              </div>
            ))}
          </div>
        </section>

        <section className="band band-alt" aria-labelledby="more-title">
          <div className="wrap">
            <h2 id="more-title">The rest of the site</h2>
            <ul className="page-links">
              {otherPages.map(([title, href]) => (
                <li key={href}>
                  <Link href={href}>{title}</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </>
  );
}
