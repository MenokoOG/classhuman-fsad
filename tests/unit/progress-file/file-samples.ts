import { parseProgressFile } from "@/progress-file/parse-progress";
import type { ProgressFileError } from "@/progress-file/progress-file-errors";
import { serializeProgress, type SerializeOptions } from "@/progress-file/serialize-progress";
import type { ProgressState } from "@/progress/progress-types";
import { bytes, COURSE, EXPORTED_AT, hash } from "../../fixtures/progress-samples";

/** What the progress file tests share: fixed write options and short ways to write, read and reject a file. */

export const serializeOptions: SerializeOptions = { appVersion: "0.1.0", exportedAt: EXPORTED_AT, hash };

/** A file whose checksum is right for its state, so the later checks are reached. */
export const fileFor = (state: ProgressState): Promise<string> => serializeProgress(state, serializeOptions);

export const parse = (input: string | Uint8Array) =>
  parseProgressFile(typeof input === "string" ? bytes(input) : input, { hash, course: COURSE });

export async function errorOf(input: string | Uint8Array): Promise<ProgressFileError> {
  const result = await parse(input);
  if (result.ok) throw new Error("expected the file to be rejected");
  return result.error;
}

export const codeOf = async (input: string | Uint8Array): Promise<string> => (await errorOf(input)).code;

/** A progress file as Outpost 9 writes one: its own format name, lesson titles and a quiz section. */
export const OUTPOST9_FILE = [
  "---",
  "format: outpost9-progress",
  "formatVersion: 1",
  "courseId: outpost9-python",
  "courseVersion: 1.0.0",
  "appVersion: 1.0.0",
  "exportedAt: 2026-12-29T12:00:00.000Z",
  `checksum: sha256:${"0123456789abcdef".repeat(4)}`,
  "---",
  "",
  "# Outpost 9 progress",
  "",
  "> Your progress in the Outpost 9 Python course.",
  "> To use it, open the Progress page of the course and choose this file.",
  "> A file that was edited by hand is rejected.",
  "",
  "## Completed lessons",
  "",
  "- pcep-1: Wake the station",
  "",
  "## Quiz results",
  "",
  "### pcep-exam",
  "",
  "- score: 27",
  "- total: 31",
  "- bestPercent: 87",
  "- completedAt: 2026-12-29T11:58:03.120Z",
  "- answer pcep-1-q1: 0",
  "",
].join("\n");
