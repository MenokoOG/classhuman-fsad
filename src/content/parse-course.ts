import { ContentError } from "./content-errors.ts";
import { isContainerOpen, parseContainer } from "./parse-container.ts";
import { expectHeaderKeys, headerInt, headerValue, parseContentHeader } from "./parse-content-header.ts";
import type { HeaderField } from "./parse-content-header.ts";
import { expectInfoKeys } from "./parse-fence-info.ts";
import { parseMap } from "./parse-map.ts";
import type { Course, MapRow, SourceFile } from "./types.ts";

/** What course.md alone holds. The loader adds the stages and the pages. */
export type CourseFile = Omit<Course, "stages" | "home" | "pages" | "finder">;

const COUNTS = ["stages", "lessons", "steps", "breakSteps", "criteria", "reveals", "files", "notTested"] as const;
const ONE_MAP = "the body of course.md is exactly 1 :::map block";

/** The first non-blank line from file line `from` on, or 0 when there is none. */
function textLine(lines: readonly string[], from: number): number {
  return lines.findIndex((text, index) => index >= from - 1 && text !== "") + 1;
}

/** The body of course.md: 1 `:::map` container, rows on consecutive lines, and nothing else. */
function mapRows(file: string, lines: readonly string[], from: number): MapRow[] {
  const at = textLine(lines, from);
  if (at === 0 || !isContainerOpen(lines[at - 1] as string)) throw new ContentError(file, at, "map", ONE_MAP);
  const container = parseContainer(file, lines, at);
  if (container.name !== "map") throw new ContentError(file, at, "map", ONE_MAP);
  expectInfoKeys(file, at, { kind: "map", attrs: container.attrs, flags: container.flags }, {});
  const blank = container.blankLines[0];
  if (blank !== undefined) throw new ContentError(file, blank, "map", "rows sit on consecutive lines; remove the blank line");
  const after = textLine(lines, container.end + 1);
  if (after > 0) throw new ContentError(file, after, "map", ONE_MAP);
  return parseMap(file, container.rows);
}

/**
 * Parse course.md: the course header with its 8 expected counts, and the
 * flight map rows. The counts are compared with the parsed course later, by
 * validator rule V28.
 *
 * @throws ContentError naming the file, the line and the key or block.
 */
export function parseCourseFile(source: SourceFile): CourseFile {
  const { file, lines } = source;
  const header = parseContentHeader(source);
  expectHeaderKeys(header, ["kind", "id", "version", "title", "description", ...COUNTS]);
  if (headerValue(header, "kind") !== "course") throw new ContentError(file, (header.fields.get("kind") as HeaderField).line, "kind", 'expected "course"');
  const count = (key: (typeof COUNTS)[number]): number => headerInt(header, key);
  return {
    file,
    id: headerValue(header, "id", "slug"),
    version: headerValue(header, "version", "semver"),
    title: headerValue(header, "title"),
    description: headerValue(header, "description"),
    expected: {
      stages: count("stages"),
      lessons: count("lessons"),
      steps: count("steps"),
      breakSteps: count("breakSteps"),
      criteria: count("criteria"),
      reveals: count("reveals"),
      files: count("files"),
      notTested: count("notTested"),
    },
    mapRows: mapRows(file, lines, header.bodyLine),
  };
}
