import { ContentError } from "./content-errors.ts";
import { parseBlocks } from "./parse-blocks.ts";
import { parseContainer } from "./parse-container.ts";
import type { ContainerRow } from "./parse-container.ts";
import { expectHeaderKeys, headerValue, parseContentHeader } from "./parse-content-header.ts";
import type { HeaderField } from "./parse-content-header.ts";
import { expectInfoKeys } from "./parse-fence-info.ts";
import { expectFences } from "./source-file.ts";
import { rememberLine } from "./source-lines.ts";
import type { FinderHit, FinderPage, FinderSituation, SourceFile } from "./types.ts";

const OPEN = /^:::finder(?: |$)/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHAPE = "the body of finder.md is 1 paragraph, a blank line, then 1 :::finder block";
const ROWS = 'rows are "Situation: text", then 1 or more "Hit: lesson id | title | blurb"';
const NO_HIT = 'this situation has no "Hit: " line';

/** The rows of the `:::finder` container as situations, each with its hits. Each one's file line is remembered, for the validator. */
function situations(file: string, rows: readonly ContainerRow[]): FinderSituation[] {
  const found: { readonly text: string; readonly hits: FinderHit[]; readonly line: number }[] = [];
  for (const row of rows) {
    const last = found.at(-1);
    if (row.text.startsWith("Situation: ")) {
      if (last && last.hits.length === 0) throw new ContentError(file, last.line, "finder", NO_HIT);
      if (row.text.length === 11) throw new ContentError(file, row.line, "finder", ROWS);
      found.push({ text: row.text.slice(11), hits: [], line: row.line });
      continue;
    }
    const [lessonId, title, blurb, ...rest] = row.text.startsWith("Hit: ") ? row.text.slice(5).split(" | ") : [];
    if (!last || !lessonId || !title || !blurb || rest.length > 0) throw new ContentError(file, row.line, "finder", ROWS);
    if (!SLUG.test(lessonId)) throw new ContentError(file, row.line, "finder", `"${lessonId}" isn't a lesson id`);
    last.hits.push(rememberLine({ lessonId, title, blurb }, row.line));
  }
  const last = found.at(-1);
  if (last && last.hits.length === 0) throw new ContentError(file, last.line, "finder", NO_HIT);
  return found.map(({ text, hits, line }) => rememberLine({ text, hits }, line));
}

/**
 * Parse pages/finder.md: the header, 1 intro paragraph and the `:::finder`
 * block. That each hit names a lesson with a `finderLabel` is left to
 * validator rule V24.
 *
 * @throws ContentError naming the file, the line and the key or block.
 */
export function parseFinder(source: SourceFile): FinderPage {
  const { file, lines, fenceLines } = source;
  const header = parseContentHeader(source);
  expectHeaderKeys(header, ["kind", "id", "title"]);
  const line = (key: string): number => (header.fields.get(key) as HeaderField).line;
  if (headerValue(header, "kind") !== "page") throw new ContentError(file, line("kind"), "kind", 'expected "page"');
  if (headerValue(header, "id") !== "finder") throw new ContentError(file, line("id"), "id", 'expected "finder"');
  if (file.split("/").at(-1) !== "finder.md") throw new ContentError(file, line("id"), "id", "a page's id equals its file name; this file isn't finder.md");
  expectFences(file, lines);
  const at = lines.findIndex((text, index) => index >= header.bodyLine - 1 && OPEN.test(text) && !fenceLines.has(index + 1)) + 1;
  if (at === 0) throw new ContentError(file, 0, "finder", SHAPE);
  const [intro, ...more] = parseBlocks(file, lines, header.bodyLine, at - 1, { section: "page", lessonId: null });
  if (intro?.kind !== "paragraph" || more.length > 0 || lines[at - 2] !== "") throw new ContentError(file, at, "finder", SHAPE);
  const container = parseContainer(file, lines, at);
  expectInfoKeys(file, at, { kind: "finder", attrs: container.attrs, flags: container.flags }, {});
  const blank = container.blankLines[0];
  if (blank !== undefined) throw new ContentError(file, blank, "finder", "rows sit on consecutive lines; remove the blank line");
  const after = lines.findIndex((text, index) => index >= container.end && text !== "") + 1;
  if (after > 0) throw new ContentError(file, after, "finder", SHAPE);
  return { file, title: headerValue(header, "title"), intro: intro.text, situations: situations(file, container.rows) };
}
