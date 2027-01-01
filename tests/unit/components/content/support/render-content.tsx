import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TrainerNotesProvider } from "@/components/providers/trainer-notes-provider";
import { parseLesson } from "@/content/parse-lesson";
import type { Block, Lesson } from "@/content/types";
import type { ProgressIndex } from "@/progress/progress-index";
import { readFixture } from "../../../../fixtures/content/helpers";
import { WithProgress } from "../../../../helpers/progress";

/** The stage the fixture lesson is parsed under. */
export const FIXTURE_STAGE = { id: "wake-the-rookery", repo: "rookery" } as const;

/** The fixture lesson that holds every block kind: lesson `z9`. */
export function everyBlockLesson(): Lesson {
  return parseLesson(readFixture("every-block.md"), FIXTURE_STAGE);
}

/** The first block of `kind` in a list of blocks. */
export function blockOf<Kind extends Block["kind"]>(blocks: readonly Block[], kind: Kind, nth = 0): Extract<Block, { kind: Kind }> {
  const found = blocks.filter((block): block is Extract<Block, { kind: Kind }> => block.kind === kind)[nth];
  if (!found) throw new Error(`no ${kind} block number ${nth} here`);
  return found;
}

/** The providers the site's layout puts around every page. */
export function Providers({ children, course }: { readonly children: ReactNode; readonly course?: ProgressIndex }) {
  return (
    <TrainerNotesProvider>
      <WithProgress course={course}>{children}</WithProgress>
    </TrainerNotesProvider>
  );
}

/** The HTML the build writes for `node`: no effects run, so nothing is read from storage. */
export function markup(node: ReactNode, course?: ProgressIndex): string {
  return renderToStaticMarkup(<Providers course={course}>{node}</Providers>);
}

/** That HTML as elements to query. Needs the jsdom environment. */
export function dom(node: ReactNode, course?: ProgressIndex): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = markup(node, course);
  return host;
}

/** The text of every element that matches. */
export function texts(root: ParentNode, selector: string): (string | null)[] {
  return [...root.querySelectorAll(selector)].map((each) => each.textContent);
}
