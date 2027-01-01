"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { stageClass } from "@/design/stage-class";
import { lessonPath } from "@/lib/routes";

/** One lesson that answers a situation. `label` is the lesson's own finder label, so a renamed lesson can't leave a stale link. */
export interface FinderHitView {
  readonly lessonId: string;
  readonly stageId: string;
  readonly label: string;
  readonly title: string;
  readonly blurb: string;
}

/** One situation and its hits. `stageId` is the stage of the first hit, and colors the chip. */
export interface FinderChoice {
  readonly text: string;
  readonly stageId: string;
  readonly hits: readonly FinderHitView[];
}

const never = (): (() => void) => () => undefined;

function Hits({ hits }: { readonly hits: readonly FinderHitView[] }) {
  return (
    <div className="finder-hits">
      {hits.map((hit, at) => (
        <div key={at} className={`finder-hit ${stageClass(hit.stageId)}`}>
          <div>
            <b className="finder-hit-title">{hit.title}</b>
            <div className="finder-hit-lesson">
              <Link href={lessonPath(hit.lessonId)}>{hit.label}</Link>
            </div>
          </div>
          <div className="finder-hit-blurb">{hit.blurb}</div>
        </div>
      ))}
    </div>
  );
}

/**
 * The problem finder: 1 chip per situation, and the hits of the picked one in
 * a live region. The first situation is picked at the start.
 *
 * The server can't know a script will run, so it renders every situation
 * under its own heading, and a reader with scripts off gets the whole list.
 * Once this runs in the browser it marks itself live and shows 1 situation.
 * The stylesheet hides the chips where scripts are off.
 *
 * The lists never change order, so a place in the list is the key. A pick
 * draws its hits as new elements, so the live region reads them as added.
 */
export function Finder({ choices }: { readonly choices: readonly FinderChoice[] }) {
  const live = useSyncExternalStore(never, () => true, () => false);
  const [picked, setPicked] = useState(0);
  const shown = choices[picked];
  return (
    <div className={live ? "finder finder-live" : "finder"}>
      <div className="finder-chips" role="group" aria-label="Situations">
        {choices.map((choice, at) => (
          <button key={at} type="button" className={`finder-chip ${stageClass(choice.stageId)}`} aria-pressed={at === picked} onClick={() => setPicked(at)}>
            {choice.text}
          </button>
        ))}
      </div>
      <div className="finder-results" aria-live="polite">
        {live
          ? shown && <Hits key={picked} hits={shown.hits} />
          : choices.map((choice, at) => (
              <section key={at} className="finder-situation">
                <h2 className="finder-question">{choice.text}</h2>
                <Hits hits={choice.hits} />
              </section>
            ))}
      </div>
    </div>
  );
}
