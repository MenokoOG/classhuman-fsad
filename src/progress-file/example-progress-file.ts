import { webCryptoSha256 } from "@/lib/sha256";
import type { ProgressIndex } from "@/progress/progress-index";
import { PROGRESS_FORMAT_VERSION, type ProgressState } from "@/progress/progress-types";
import { parseProgressFile } from "./parse-progress";
import { progressFileName, serializeProgress } from "./serialize-progress";

/** A fixed time, so every build writes the same example. */
const EXPORTED_AT = new Date("2026-12-31T18:04:05.000Z");
/**
 * progressFileName reads the local date. This is the UTC date of EXPORTED_AT as a local date,
 * so the name is the same in every time zone and matches the exportedAt line in the file.
 */
const EXPORTED_ON = new Date(EXPORTED_AT.getUTCFullYear(), EXPORTED_AT.getUTCMonth(), EXPORTED_AT.getUTCDate());

export interface ExampleProgressFile {
  readonly fileName: string;
  readonly text: string;
}

/**
 * Build time only. A short, real progress file for the explainer: the first
 * lesson ticked, with its first step and its first criterion where it has
 * them. It's written by the same code as a download and read back by the
 * same code as an import, so the page can't show a file the course would
 * reject.
 *
 * @throws Error when the course has no lesson, when there is no SHA-256, or when the example doesn't read back.
 */
export async function buildExampleProgressFile(index: ProgressIndex, appVersion: string): Promise<ExampleProgressFile> {
  const firstLesson = index.lessons[0];
  if (!firstLesson) throw new Error("The example progress file needs a course with a lesson.");
  const hash = webCryptoSha256();
  if (!hash) throw new Error("The example progress file needs SHA-256 from Web Crypto at build time.");

  const state: ProgressState = {
    formatVersion: PROGRESS_FORMAT_VERSION,
    courseId: index.id,
    courseVersion: index.version,
    completedLessons: [firstLesson.id],
    doneSteps: firstLesson.stepIds.slice(0, 1),
    metCriteria: firstLesson.criterionIds.slice(0, 1),
  };
  const text = await serializeProgress(state, { appVersion, exportedAt: EXPORTED_AT, hash });

  const readBack = await parseProgressFile(new TextEncoder().encode(text), { hash, course: index });
  if (!readBack.ok) throw new Error(`The example progress file doesn't read back: ${readBack.error.code}`);
  return { fileName: progressFileName(EXPORTED_ON), text };
}
