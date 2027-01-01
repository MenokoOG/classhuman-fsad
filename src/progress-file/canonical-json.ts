import { sortProgress, type ProgressState } from "@/progress/progress-types";

export type JsonValue = string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/**
 * JSON with object keys sorted by UTF-16 code unit and no whitespace, so equal
 * values always give the same text. Arrays keep their order.
 *
 * @throws RangeError on a number JSON cannot carry.
 */
export function canonicalJson(value: JsonValue): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new RangeError("Canonical JSON cannot hold a number that is not finite");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as { readonly [key: string]: JsonValue };
  const members = Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key] as JsonValue)}`);
  return `{${members.join(",")}}`;
}

/**
 * The text the checksum covers: the 6 state fields, each list sorted by code
 * unit, as canonical JSON. Anything else on the object is left out.
 */
export function canonicalProgressJson(state: ProgressState): string {
  const sorted = sortProgress(state);
  return canonicalJson({
    formatVersion: sorted.formatVersion,
    courseId: sorted.courseId,
    courseVersion: sorted.courseVersion,
    completedLessons: sorted.completedLessons,
    doneSteps: sorted.doneSteps,
    metCriteria: sorted.metCriteria,
  });
}
