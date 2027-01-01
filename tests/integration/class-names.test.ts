import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadCourse } from "@/content/load-course";
import { stageClass } from "@/design/stage-class";
import { appSources, classesIn, type AppSource } from "../unit/app/support/app-sources";
import { classNames, readSheet } from "../unit/design/support/read-css";

// The class contract. A class name is private to the unit that writes both the markup and the sheet,
// or it's one of a few shared names. This test reads every source file that can write a class, and
// every sheet, so a class with no rule, a rule with no class and a rule that reaches into another
// unit's markup all fail here.

interface Unit { readonly name: string; readonly folders: readonly string[]; readonly sheets: readonly string[] }

/** Who writes which markup, and which sheets style it. */
const UNITS: readonly Unit[] = [
  { name: "app", folders: ["src/app"], sheets: ["layout.css", "hero.css"] },
  { name: "shell", folders: ["src/components/shell"], sheets: ["shell.css", "map.css"] },
  { name: "content", folders: ["src/components/content"], sheets: ["lesson.css", "blocks.css", "code.css"] },
  { name: "progress", folders: ["src/components/progress"], sheets: ["progress.css"] },
];
/** The sheets every unit builds on. Only these define a shared class. */
const BASE_SHEETS = ["fonts.css", "tokens.css", "stages.css", "base.css"];
/** Folders that belong to no sheet: the drawings, and the providers, which draw nothing. */
const OTHER_FOLDERS = ["src/design", "src/components/providers"];

const STAGE_CLASSES = loadCourse().stages.map((stage) => stageClass(stage.id));
/** The names that cross a unit border. `bar` is the weights bar, and `birds` the hero's bird group: `src/design` draws both. */
const SHARED_NAMES = ["band", "band-alt", "wrap", "visually-hidden", "skip-link", "bar"];
const BIRDS = "birds";
const shared = new Set([...SHARED_NAMES, BIRDS, ...STAGE_CLASSES]);

const definedIn = (sheets: readonly string[]): Set<string> => new Set(sheets.flatMap((name) => [...classNames(readSheet(name))]));
const sourcesOf = (folders: readonly string[]): AppSource[] => folders.flatMap((folder) => appSources(folder));

/** The class names a source file holds in a `..._CLASS` table, which a `className` then reads by key. */
function tableClasses(text: string): string[] {
  return [...text.matchAll(/const \w+_CLASS\b[^=]*=\s*\{([^}]*)\}/g)].flatMap((table) =>
    [...(table[1] ?? "").matchAll(/:\s*"([^"]*)"/g)].flatMap((value) => (value[1] ?? "").split(/\s+/).filter(Boolean)),
  );
}

/** A string a condition compares with, as in `view === "done" ? "notice" : undefined`, is no class name. */
const withoutCompared = (text: string): string => text.replace(/[!=]==\s*"[^"]*"/g, "=== 0");

/** Every class a set of files writes. A stage class is never written out: it comes from `stageClass`. */
const written = (sources: readonly AppSource[]): Set<string> =>
  new Set(sources.flatMap(({ text }) => [...classesIn(withoutCompared(text)), ...tableClasses(text)]));

/** True when some file holds `name` as a whole word inside a string. */
function isWritten(sources: readonly AppSource[], name: string): boolean {
  const word = new RegExp(`["\`'][^"\`'\\n]*(?<![\\w-])${name}(?![\\w-])[^"\`'\\n]*["\`']`);
  return sources.some(({ text }) => word.test(text));
}

const everySource = sourcesOf([...UNITS.flatMap((unit) => unit.folders), ...OTHER_FOLDERS]);
const everySheet = [...BASE_SHEETS, ...UNITS.flatMap((unit) => unit.sheets)];

describe("what the test reads", () => {
  it("is every sheet, each with 1 owner", () => {
    expect([...everySheet].sort()).toEqual(readdirSync("src/styles").sort());
    expect(new Set(everySheet).size).toBe(everySheet.length);
  });

  it("is every folder that can write a class", () => {
    const folders = readdirSync("src/components", { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `src/components/${entry.name}`);
    const read = [...UNITS.flatMap((unit) => unit.folders), ...OTHER_FOLDERS];
    expect(folders.filter((folder) => !read.includes(folder))).toEqual([]);
    expect(everySource.length).toBeGreaterThan(60);
  });

  it("is every className, since each is written in a form the test can read", () => {
    // A string, a template or a choice between strings is read as written. A table is read by tableClasses.
    // A bare `className` hands on a prop, and the caller's own string is read where it's written.
    const unread = everySource.flatMap(({ file, text }) =>
      [...text.matchAll(/className=\{([^}"`]*)\}/g)].map((found) => found[1] ?? "").filter((value) => !/^(?:className|\w+_CLASS\[[\w.]+\]|stageClass\([\w.]+\))$/.test(value)).map((value) => `${file}: ${value}`),
    );
    expect(unread).toEqual([]);
  });

  it("finds a class in each form", () => {
    const names = written(everySource);
    expect([...names]).toEqual(expect.arrayContaining(["hero", "fact-not-tested", "note-warn", "map-badge-small", "finder-live", "step-box", "notice", "lesson-page"]));
    expect(names.size).toBeGreaterThan(150);
  });
});

describe("the shared class names", () => {
  it("are the ones the base sheets define, and nothing else is defined there", () => {
    expect([...definedIn(["base.css"])].sort()).toEqual([...SHARED_NAMES].sort());
    expect([...definedIn(["stages.css"])].sort()).toEqual([...STAGE_CLASSES].sort());
    expect([...definedIn(["fonts.css", "tokens.css"])]).toEqual([]);
  });

  it("are each used by some markup", () => {
    expect(SHARED_NAMES.filter((name) => !isWritten(everySource, name))).toEqual([]);
  });

  it("include the bird group, which the drawing carries and the hero sheet hides on a small screen", () => {
    expect(isWritten(sourcesOf(["src/design"]), BIRDS)).toBe(true);
    expect(classNames(readSheet("hero.css")).has(BIRDS)).toBe(true);
    expect(UNITS.flatMap((unit) => unit.sheets).filter((sheet) => classNames(readSheet(sheet)).has(BIRDS))).toEqual(["hero.css"]);
  });

  it("never include a stage class written out by hand: it comes from stageClass", () => {
    const byHand = everySource.filter(({ file, text }) => file !== "src/design/stage-class.ts" && STAGE_CLASSES.some((name) => text.includes(name)));
    expect(byHand.map(({ file }) => file)).toEqual([]);
    expect(everySource.filter(({ text }) => /className=[^>]*stageClass\(/.test(text)).length).toBeGreaterThan(8);
  });
});

describe("every class a component writes", () => {
  it("has a selector in some sheet", () => {
    const defined = definedIn(everySheet);
    expect([...written(everySource)].filter((name) => !defined.has(name)).sort()).toEqual([]);
  });

  it.each(UNITS)("is the $name unit's own, or shared, when the $name unit writes it", (unit) => {
    const own = definedIn(unit.sheets);
    expect([...written(sourcesOf(unit.folders))].filter((name) => !own.has(name) && !shared.has(name)).sort()).toEqual([]);
  });

  it("is a shared name when a drawing or a provider writes it", () => {
    expect([...written(sourcesOf(OTHER_FOLDERS))].filter((name) => !shared.has(name))).toEqual([]);
  });
});

describe("every class selector in a unit's sheets", () => {
  it.each(UNITS)("is written by the $name unit, or shared", (unit) => {
    const sources = sourcesOf(unit.folders);
    // The highlighter writes the hljs- names into the code it colors, so no component holds them.
    const unused = [...definedIn(unit.sheets)].filter((name) => !name.startsWith("hljs-") && !shared.has(name) && !isWritten(sources, name));
    expect(unused.sort()).toEqual([]);
  });

  it("belongs to 1 unit only", () => {
    const owners = new Map<string, string[]>();
    for (const unit of UNITS) for (const name of definedIn(unit.sheets)) if (!shared.has(name)) owners.set(name, [...(owners.get(name) ?? []), unit.name]);
    expect([...owners].filter(([, units]) => units.length > 1)).toEqual([]);
  });

  it("keeps the hljs- names in the code sheet", () => {
    const holders = everySheet.filter((sheet) => [...classNames(readSheet(sheet))].some((name) => name.startsWith("hljs-")));
    expect(holders).toEqual(["code.css"]);
  });
});
