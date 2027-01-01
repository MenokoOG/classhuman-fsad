import { findUnknownItems } from "@/progress/find-unknown-items";
import type { ProgressIndex } from "@/progress/progress-index";
import { PROGRESS_FORMAT_VERSION, type ProgressState } from "@/progress/progress-types";
import { validateProgressState } from "@/progress/validate-progress-state";
import { canonicalProgressJson } from "./canonical-json";
import { parseProgressHeader } from "./parse-progress-header";
import { parseProgressSections } from "./parse-progress-sections";
import { fileErrors, type ProgressFileError } from "./progress-file-errors";
import { MAX_FILE_BYTES, type Sha256 } from "./progress-file-format";

export interface ParseContext {
  readonly hash: Sha256;
  /** The course the file must belong to. */
  readonly course: ProgressIndex;
}

export type ParseResult =
  | { readonly ok: true; readonly state: ProgressState; readonly exportedAt: string; readonly appVersion: string }
  | { readonly ok: false; readonly error: ProgressFileError };

/**
 * Read an uploaded progress file. The bytes are untrusted. Nothing is thrown
 * for a bad file: the result carries one error code and a message. The file's
 * name is never seen here.
 *
 * Order of checks, first failure wins: size, text, header, format and
 * version, course, sections, shape, checksum, then ids against the course.
 */
export async function parseProgressFile(bytes: Uint8Array, context: ParseContext): Promise<ParseResult> {
  const fail = (error: ProgressFileError): ParseResult => ({ ok: false, error });
  if (bytes.byteLength > MAX_FILE_BYTES) return fail(fileErrors.tooLarge());

  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Not UTF-8. The student is told so by the NOT_TEXT message.
    return fail(fileErrors.notText());
  }
  const lines = text.split(/\r?\n/);

  const head = parseProgressHeader(lines);
  if (!head.ok) return fail(head.error);
  const { header } = head;
  if (header.courseId !== context.course.id) return fail(fileErrors.wrongCourse(header.courseId, context.course.id));

  const body = parseProgressSections(lines, header.bodyStart);
  if (!body.ok) return fail(body.error);

  const checked = validateProgressState({
    formatVersion: PROGRESS_FORMAT_VERSION,
    courseId: header.courseId,
    courseVersion: header.courseVersion,
    ...body.lists,
  });
  if (!checked.ok) return fail(fileErrors.badSection(null));

  if ((await context.hash(canonicalProgressJson(checked.state))) !== header.checksum) return fail(fileErrors.checksumMismatch());

  const unknown = findUnknownItems(checked.state, context.course);
  if (unknown.length > 0) return fail(fileErrors.unknownItems(unknown));

  return { ok: true, state: checked.state, exportedAt: header.exportedAt, appVersion: header.appVersion };
}
