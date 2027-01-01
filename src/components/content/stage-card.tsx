import Link from "next/link";
import { StageCount } from "@/components/progress/stage-count";
import type { Stage } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { lessonPath, stagePath } from "@/lib/routes";
import { InlineText } from "./inline-text";

/**
 * One stage on the home page's path: what it is, what you can do after it,
 * what to show, where to start and how many of its lessons are done. The
 * title links to the stage's own page. The 2 bold labels are the course's own.
 */
export function StageCard({ stage }: { readonly stage: Stage }) {
  const first = stage.lessons[0];
  return (
    <article className={`stage-card ${stageClass(stage.id)}`}>
      <div className="stage-head">
        <h3>
          <Link href={stagePath(stage.id)}>{stage.title}</Link>
        </h3>
        <span className="stage-subject">{stage.subject}</span>
        <span className="stage-label">{stage.label}</span>
      </div>
      <div className="stage-body">
        <p>
          <InlineText text={stage.blurb} />
        </p>
        <p>
          <strong>After this you can:</strong> <InlineText text={stage.afterThis} />
        </p>
        <p>
          <strong>Show your lead:</strong> <InlineText text={stage.showYourLead} />
        </p>
        <p className="stage-links">
          {first ? (
            <Link className="stage-start" href={lessonPath(first.id)}>
              {stage.startText}
            </Link>
          ) : null}
          <StageCount stageId={stage.id} />
        </p>
      </div>
    </article>
  );
}
