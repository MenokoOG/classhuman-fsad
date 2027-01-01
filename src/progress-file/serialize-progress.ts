import { sortProgress, type ProgressState } from "@/progress/progress-types";
import { canonicalProgressJson } from "./canonical-json";
import {
  FILE_FORMAT,
  FILE_FORMAT_VERSION,
  FILE_NAME_PREFIX,
  HEADER_FENCE,
  NOTE_LINES,
  SECTIONS,
  TITLE_LINE,
  type Sha256,
} from "./progress-file-format";

export interface SerializeOptions {
  readonly appVersion: string;
  readonly exportedAt: Date;
  readonly hash: Sha256;
}

/**
 * Write progress as a version 1 progress file. The Markdown sections are the
 * data: 3 lists of bare ids, each sorted by code unit. The state is written
 * as given. Leaving out ids the course doesn't have is the caller's job
 * (`keepKnownItems`), because a file that names one is refused on import.
 */
export async function serializeProgress(state: ProgressState, options: SerializeOptions): Promise<string> {
  const sorted = sortProgress(state);
  const checksum = await options.hash(canonicalProgressJson(sorted));
  const lines = [
    HEADER_FENCE,
    `format: ${FILE_FORMAT}`,
    `formatVersion: ${FILE_FORMAT_VERSION}`,
    `courseId: ${sorted.courseId}`,
    `courseVersion: ${sorted.courseVersion}`,
    `appVersion: ${options.appVersion}`,
    `exportedAt: ${options.exportedAt.toISOString()}`,
    `checksum: sha256:${checksum}`,
    HEADER_FENCE,
    "",
    TITLE_LINE,
    "",
    ...NOTE_LINES,
    "",
  ];
  for (const { heading, list } of SECTIONS) {
    lines.push(heading, "");
    for (const id of sorted[list]) lines.push(`- ${id}`);
    if (sorted[list].length > 0) lines.push("");
  }
  return lines.join("\n");
}

const two = (value: number): string => String(value).padStart(2, "0");

/** `fsad-progress-YYYY-MM-DD.md`, with the date as the student's clock shows it. */
export function progressFileName(date: Date): string {
  return `${FILE_NAME_PREFIX}${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.md`;
}
