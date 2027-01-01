import { splitSections } from "./block-sections.ts";
import { ContentError } from "./content-errors.ts";
import { parseBlocks } from "./parse-blocks.ts";
import { expectHeaderKeys, headerFlag, headerInline, headerInt, headerOptional, headerValue, parseContentHeader } from "./parse-content-header.ts";
import type { HeaderField } from "./parse-content-header.ts";
import { parseFiles } from "./parse-files.ts";
import type { Block, Lesson, SourceFile, Stage } from "./types.ts";

const REQUIRED = ["kind", "id", "order", "title", "badge", "short", "tag", "lede"];
const OPTIONAL = ["badgeSmall", "navLabel", "finderLabel"];
const COLUMNS = ["Teach", "Steps"] as const;
const FILES = ["Reference files"] as const;

/**
 * Parse one lesson file: the header, the `## Teach` and `## Steps` columns,
 * and the optional `## Reference files`. `stage` gives the lesson its stage id
 * and gives each file with no `repo` the stage's repo. What needs the whole
 * lesson or course (rules V2 to V9) is left to the validator.
 *
 * @throws ContentError naming the file, the line and the key or block.
 */
export function parseLesson(source: SourceFile, stage: Pick<Stage, "id" | "repo">): Lesson {
  const { file, lines } = source;
  const header = parseContentHeader(source);
  expectHeaderKeys(header, REQUIRED, OPTIONAL);
  if (headerValue(header, "kind") !== "lesson") throw new ContentError(file, (header.fields.get("kind") as HeaderField).line, "kind", 'expected "lesson"');
  const id = headerValue(header, "id", "slug");
  const short = headerValue(header, "short");
  const sections = splitSections(file, lines, header.bodyLine, COLUMNS, FILES);
  const column = (name: (typeof COLUMNS)[number], section: "teach" | "steps"): Block[] => {
    const range = sections.get(name) as { readonly from: number; readonly to: number };
    return parseBlocks(file, lines, range.from, range.to, { section, lessonId: id });
  };
  const files = sections.get("Reference files");
  return {
    id,
    stageId: stage.id,
    order: headerInt(header, "order"),
    title: headerValue(header, "title"),
    badge: headerValue(header, "badge"),
    badgeSmall: headerFlag(header, "badgeSmall"),
    short,
    navLabel: headerOptional(header, "navLabel") ?? short,
    finderLabel: headerOptional(header, "finderLabel"),
    tag: headerValue(header, "tag"),
    lede: headerInline(header, "lede"),
    teach: column("Teach", "teach"),
    steps: column("Steps", "steps"),
    files: files ? parseFiles(file, lines, files.from, files.to, { lessonId: id, stageRepo: stage.repo }) : [],
    file,
  };
}
