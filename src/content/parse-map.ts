import { ContentError } from "./content-errors.ts";
import type { ContainerRow } from "./parse-container.ts";
import { rememberLine } from "./source-lines.ts";
import type { MapRow } from "./types.ts";

const PREFIX = "Row: ";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHAPE = 'each row is "Row: title | stage id", with ", " between 2 or more stage ids';

/**
 * Read the rows of the `:::map` container in course.md: 1 flight map row per
 * line, a title and the stages it holds. How many rows there are, and that
 * every stage sits in exactly 1, is left to validator rules V21 and V23. Each
 * row's file line is remembered, for those rules to name.
 *
 * @throws ContentError on a row of any other shape, at that row's file line.
 */
export function parseMap(file: string, rows: readonly ContainerRow[]): MapRow[] {
  return rows.map((row) => {
    const [title, ids, ...rest] = row.text.startsWith(PREFIX) ? row.text.slice(PREFIX.length).split(" | ") : [];
    if (!title || !ids || rest.length > 0) throw new ContentError(file, row.line, "map", SHAPE);
    const stageIds = ids.split(", ");
    const bad = stageIds.find((id) => !SLUG.test(id));
    if (bad !== undefined) throw new ContentError(file, row.line, "map", `"${bad}" isn't a stage id; ${SHAPE}`);
    return rememberLine({ title, stageIds }, row.line);
  });
}
