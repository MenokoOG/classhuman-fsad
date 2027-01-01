/** What the page's script holds that the course needs: 4 constants, each written as a JSON literal on 1 line. */
export interface ScriptData {
  /** One entry per lesson, in course order: its key, its short name and its flight map row. */
  readonly lessons: readonly { readonly key: string; readonly short: string; readonly row: number }[];
  /** The flight map's row titles. */
  readonly rows: readonly string[];
  /** The finder's name for a lesson, by lesson key. */
  readonly names: ReadonlyMap<string, string>;
  readonly finder: readonly { readonly text: string; readonly hits: readonly { readonly title: string; readonly lessonId: string; readonly blurb: string }[] }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";

function constant(script: string, name: string): unknown {
  const found = [...script.matchAll(new RegExp(`^const ${name} = (.*);$`, "gm"))];
  if (found.length !== 1) throw new Error(`the script has ${found.length} lines "const ${name} = ...;", expected 1`);
  try {
    return JSON.parse((found[0] as RegExpMatchArray)[1] as string);
  } catch (cause) {
    throw new Error(`the script's ${name} isn't a JSON literal (${cause instanceof Error ? cause.message : String(cause)})`, { cause });
  }
}

/**
 * Read `ST`, `GROUPS`, `names` and `finder` from the script's text.
 *
 * @throws Error when one is missing, isn't JSON or has another shape.
 */
export function readScript(script: string): ScriptData {
  const bad = (name: string): Error => new Error(`the script's ${name} doesn't have the shape this reader knows`);
  const st = constant(script, "ST");
  const groups = constant(script, "GROUPS");
  const names = constant(script, "names");
  const finder = constant(script, "finder");
  if (!Array.isArray(st)) throw bad("ST");
  const lessons = st.map((each: unknown) => {
    if (!isRecord(each) || !isText(each.k) || !isText(each.s) || typeof each.g !== "number") throw bad("ST");
    return { key: each.k, short: each.s, row: each.g };
  });
  if (!Array.isArray(groups) || !groups.every(isText)) throw bad("GROUPS");
  if (!isRecord(names) || !Object.values(names).every(isText)) throw bad("names");
  if (!Array.isArray(finder)) throw bad("finder");
  const situations = finder.map((each: unknown) => {
    if (!Array.isArray(each) || each.length !== 2 || !isText(each[0]) || !Array.isArray(each[1]) || each[1].length === 0) throw bad("finder");
    const hits = each[1].map((hit: unknown) => {
      if (!Array.isArray(hit) || hit.length !== 3 || !hit.every(isText)) throw bad("finder");
      return { title: hit[0] as string, lessonId: hit[1] as string, blurb: hit[2] as string };
    });
    return { text: each[0], hits };
  });
  return { lessons, rows: groups, names: new Map(Object.entries(names as Record<string, string>)), finder: situations };
}
