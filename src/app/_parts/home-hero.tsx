import Link from "next/link";
import { InlineText } from "@/components/content/inline-text";
import type { HomePage, Lesson } from "@/content/types";
import { HeroScene } from "@/design/hero-scene";
import { lessonPath } from "@/lib/routes";

interface HomeHeroProps {
  readonly home: HomePage;
  /** The lesson the first button opens: the first of the course. */
  readonly first: Pick<Lesson, "id">;
}

/**
 * The top of the home page: the scene, and on a dark panel over it the brand
 * line, the title, the lede and 2 buttons. The panel is what keeps the words
 * readable over every color of the sky. The title is the page's one `h1`,
 * with no attributes.
 */
export function HomeHero({ home, first }: HomeHeroProps) {
  return (
    <section className="hero">
      <HeroScene />
      <div className="band hero-band">
        <div className="wrap">
          <div className="hero-panel">
            <p className="hero-brand">{home.brand}</p>
            <h1>{home.title}</h1>
            <p className="hero-lede">
              <InlineText text={home.lede} />
            </p>
            <p className="hero-cta">
              <Link className="hero-start" href={lessonPath(first.id)}>
                {home.ctaStart}
              </Link>
              <a className="hero-path" href="#path">
                {home.ctaPath}
              </a>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
