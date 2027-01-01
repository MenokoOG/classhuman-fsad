import { splitSections } from "./block-sections.ts";
import type { LineRange } from "./block-sections.ts";
import { ContentError } from "./content-errors.ts";
import { parseBlocks } from "./parse-blocks.ts";
import { expectHeaderKeys, headerInt, headerValue, parseContentHeader } from "./parse-content-header.ts";
import type { HeaderField } from "./parse-content-header.ts";
import type { InlineText, ParagraphBlock, RepoName, SourceFile, Stage } from "./types.ts";

/** What stage.md alone holds. The loader adds the stage's lessons. */
export type StageFile = Omit<Stage, "lessons">;

const KEYS = ["kind", "id", "order", "title", "subject", "label", "repo", "startText"];
const SECTIONS = ["Blurb", "After this you can", "Show your lead"] as const;

function isRepoName(value: string): value is RepoName {
  return value === "rookery" || value === "rookery-ts";
}

/**
 * Parse a stage.md file: the header and 3 sections of exactly 1 paragraph
 * each. That `order` and the folder name agree is left to validator rule V2.
 *
 * @throws ContentError naming the file, the line and the key or section.
 */
export function parseStage(source: SourceFile): StageFile {
  const { file, lines } = source;
  const header = parseContentHeader(source);
  expectHeaderKeys(header, KEYS);
  const line = (key: string): number => (header.fields.get(key) as HeaderField).line;
  if (headerValue(header, "kind") !== "stage") throw new ContentError(file, line("kind"), "kind", 'expected "stage"');
  const repo = headerValue(header, "repo");
  if (!isRepoName(repo)) throw new ContentError(file, line("repo"), "repo", `expected "rookery" or "rookery-ts", got "${repo}"`);
  const sections = splitSections(file, lines, header.bodyLine, SECTIONS);
  /** `parseBlocks` lets a stage section hold exactly 1 block, and only a paragraph. */
  const paragraph = (name: (typeof SECTIONS)[number]): InlineText => {
    const range = sections.get(name) as LineRange;
    const [block] = parseBlocks(file, lines, range.from, range.to, { section: "stage", lessonId: null });
    return (block as ParagraphBlock).text;
  };
  return {
    file,
    id: headerValue(header, "id", "slug"),
    order: headerInt(header, "order"),
    title: headerValue(header, "title"),
    subject: headerValue(header, "subject"),
    label: headerValue(header, "label"),
    repo,
    startText: headerValue(header, "startText"),
    blurb: paragraph("Blurb"),
    afterThis: paragraph("After this you can"),
    showYourLead: paragraph("Show your lead"),
  };
}
