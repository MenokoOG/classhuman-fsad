import { PROGRESS_FORMAT_VERSION, PROGRESS_LISTS, sortProgress, type ProgressState } from "./progress-types";

/**
 * Checks a value of unknown origin (browser storage, a parsed file) against
 * the progress shape. Allowlist only: an unknown key fails. It checks shape
 * and limits, and knows nothing about which ids the course has.
 */

export type ValidationResult =
  | { readonly ok: true; readonly state: ProgressState }
  | { readonly ok: false; readonly problem: string };

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SEMVER = /^\d+\.\d+\.\d+$/;
/** The shape of the one timestamp form the app writes: Date.prototype.toISOString(). The progress file header uses it. */
export const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** The most ids one list may hold. The 1.0 course has 548 boxes in all. */
export const MAX_LIST_ITEMS = 2000;
/** The most characters one id may have. The course id has the same limit. */
export const MAX_ID_LENGTH = 64;
/** The most characters a version may have. A real one has about 6. */
export const MAX_VERSION_LENGTH = 32;

const STATE_KEYS = ["completedLessons", "courseId", "courseVersion", "doneSteps", "formatVersion", "metCriteria"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;

const hasExactKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean =>
  Object.keys(value).sort().join() === keys.join();

/** True for a lesson, step or criterion id the state may hold: a lowercase slug of at most 64 characters. */
export function isItemId(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_ID_LENGTH && SLUG.test(value);
}

/** True for a course id: the same rule as an item id. */
export function isCourseId(value: unknown): value is string {
  return isItemId(value);
}

/** True for a version like 1.2.3 of at most 32 characters. */
export function isVersion(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_VERSION_LENGTH && SEMVER.test(value);
}

/** True for a real time exactly as toISOString() writes it. The shape alone would let through a 99th day or the 31st of February. */
export function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_TIMESTAMP.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString() === value;
}

type ListCheck = { readonly ids: readonly string[] } | { readonly problem: string };

/** One list: an array of at most 2,000 item ids with no repeats. A bad entry is named by position, never echoed. */
function checkList(value: unknown, name: string): ListCheck {
  if (!Array.isArray(value)) return { problem: `${name} must be a list` };
  if (value.length > MAX_LIST_ITEMS) return { problem: `${name} has more than ${MAX_LIST_ITEMS} items` };
  const seen = new Set<string>();
  for (const [position, id] of value.entries()) {
    if (!isItemId(id)) return { problem: `${name}[${position}] must be a lowercase slug of at most ${MAX_ID_LENGTH} characters` };
    if (seen.has(id)) return { problem: `${name} lists ${id} twice` };
    seen.add(id);
  }
  return { ids: [...seen] };
}

export function validateProgressState(value: unknown): ValidationResult {
  const fail = (problem: string): ValidationResult => ({ ok: false, problem });
  if (!isRecord(value) || !hasExactKeys(value, STATE_KEYS)) return fail(`state must have exactly the keys ${STATE_KEYS.join(", ")}`);
  if (value.formatVersion !== PROGRESS_FORMAT_VERSION) return fail(`formatVersion must be ${PROGRESS_FORMAT_VERSION}`);
  if (!isCourseId(value.courseId)) return fail(`courseId must be a lowercase slug of at most ${MAX_ID_LENGTH} characters`);
  if (!isVersion(value.courseVersion)) return fail(`courseVersion must look like 1.2.3, in at most ${MAX_VERSION_LENGTH} characters`);
  const lists: (readonly string[])[] = [];
  for (const name of PROGRESS_LISTS) {
    const checked = checkList(value[name], name);
    if ("problem" in checked) return fail(checked.problem);
    lists.push(checked.ids);
  }
  const [completedLessons = [], doneSteps = [], metCriteria = []] = lists;
  return {
    ok: true,
    state: sortProgress({
      formatVersion: PROGRESS_FORMAT_VERSION,
      courseId: value.courseId,
      courseVersion: value.courseVersion,
      completedLessons,
      doneSteps,
      metCriteria,
    }),
  };
}
