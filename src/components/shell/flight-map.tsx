import Link from "next/link";
import type { FlightRow } from "@/content/flight-map";
import { stageClass } from "@/design/stage-class";
import { lessonPath } from "@/lib/routes";
import { DoneMark } from "./done-mark";

interface FlightMapProps {
  /** The rows of the map, from `flightMap(course)`. */
  readonly rows: readonly FlightRow[];
  /** What the map is called for a screen reader: the home page's map label. */
  readonly label: string;
}

/**
 * The flight map: 1 section per row, and in it a list of stops. A stop is a
 * real link to its lesson, so Tab reaches it and Enter follows it. Its line
 * to the stop before takes the color of its own stage, and the stylesheet
 * lays a row out: no script measures anything.
 *
 * A stop is named "Lesson 3, Tools", and a done one ends with ", done" and
 * shows a check mark. The row titles are third-level headings, for a map that
 * sits under a second-level one.
 *
 * The links aren't fetched ahead: all 65 can be on screen at once.
 */
export function FlightMap({ rows, label }: FlightMapProps) {
  return (
    <nav className="flight-map" aria-label={label}>
      {rows.map((row) => (
        <section key={row.title} className="map-row">
          <h3 className="map-row-title">{row.title}</h3>
          <ol className="map-stops">
            {row.stops.map((stop) => (
              <li key={stop.lessonId} className={`map-stop ${stageClass(stop.stageId)}`}>
                <Link href={lessonPath(stop.lessonId)} prefetch={false} className="map-link">
                  <DoneMark lessonId={stop.lessonId} name={`Lesson ${stop.badge}, ${stop.short}`} />
                  <span className={stop.badgeSmall ? "map-badge map-badge-small" : "map-badge"} aria-hidden="true">
                    {stop.badge}
                  </span>
                  <span className="map-label" aria-hidden="true">
                    {stop.short}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </nav>
  );
}
