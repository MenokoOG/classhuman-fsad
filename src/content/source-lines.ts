/**
 * Where parsed values sit in their file. The content types give a line to
 * every block, and to no run of inline text, finder row or map row. A parser
 * that reads one of those tells this table its line, and the validator asks
 * the table when it reports a fault there.
 *
 * The table goes by the object itself, so it adds no field to any value, and
 * an entry goes away with its value.
 */
const lines = new WeakMap<object, number>();

/** Note that `value` was read from file line `line` (1-based). @returns the same value. */
export function rememberLine<Value extends object>(value: Value, line: number): Value {
  lines.set(value, line);
  return value;
}

/** The file line `value` was read from, or 0 when no parser placed it: the file as a whole. */
export function lineOf(value: object): number {
  return lines.get(value) ?? 0;
}
