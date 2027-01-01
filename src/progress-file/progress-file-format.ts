import type { ProgressList } from "@/progress/progress-types";

/** The fixed words of progress file format version 1. ADR 0003 documents the format. */

/** Hashes text and returns 64 lowercase hex characters. Passed in, so the codec makes no browser call. */
export type { Sha256 } from "@/lib/sha256";

export const FILE_FORMAT = "fsad-progress";
export const FILE_FORMAT_VERSION = "1";
export const MAX_FILE_BYTES = 1_048_576;

export const HEADER_FENCE = "---";
export const HEADER_KEYS = ["format", "formatVersion", "courseId", "courseVersion", "appVersion", "exportedAt", "checksum"] as const;
export type HeaderKey = (typeof HEADER_KEYS)[number];

export const CHECKSUM = /^sha256:[0-9a-f]{64}$/;

export const TITLE_LINE = "# classHuman AI FSAD progress";
/** Lines for people, right under the title. The parser skips lines that start with "> ". */
export const NOTE_LINES = [
  "> Your progress in the classHuman AI FSAD course.",
  "> To use it, open the Progress page of the course and choose this file.",
  "> A file that was edited by hand is rejected.",
];

export interface FileSection {
  readonly heading: string;
  /** The list of the state this section carries. */
  readonly list: ProgressList;
}

/** The 3 sections in file order. Each is always written, even when its list is empty. */
export const SECTIONS: readonly FileSection[] = [
  { heading: "## Completed lessons", list: "completedLessons" },
  { heading: "## Steps done", list: "doneSteps" },
  { heading: "## Criteria met", list: "metCriteria" },
];

/** One item line: `- <id>`, where the id is a lowercase slug. Nothing may follow the id. */
export const ITEM_LINE = /^- ([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** The start of a download's name: `fsad-progress-YYYY-MM-DD.md`. */
export const FILE_NAME_PREFIX = "fsad-progress-";
