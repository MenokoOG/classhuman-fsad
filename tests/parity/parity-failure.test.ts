import { readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadCourse } from "@/content/load-course";
import { writeRoot } from "../fixtures/course/small-course";
import { manifestFromContent } from "./manifest-from-content";
import { manifestDifferences } from "./manifest-diff";
import { contentPart, readManifest } from "./read-manifest";

const T0 = "content/stages/04-raise-the-second-nest/lessons/t0.md";

/** 8 small changes to lesson t0, each one a kind of drift the parity test exists to catch. */
const CHANGES: readonly (readonly [string, string])[] = [
  ["[node:sqlite](https://nodejs.org/api/sqlite.html). Versions", "[node:sqlite](https://nodejs.org/api/sqlite2.html). Versions"],
  ["Step: Check Node", "Step: Check node"],
  ["Check: It prints `v24` or higher.", "Check: It prints `v24` or above."],
  ["npm install zod@^4", "npm install zod@^5"],
  ["Fix: A network error names the host it could not reach.", "Fix: A network error names the host it couldn't reach."],
  ["results/\n```", "results/\n\n```"],
  ["expect(answer).toBe(42);", "expect(answer).toBe(43);"],
];

/** Every file under `content/`, keyed by its path from the repo root. */
function contentFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync("content", { recursive: true, withFileTypes: true })) {
    if (entry.isFile()) files[join(entry.parentPath, entry.name)] = readFileSync(join(entry.parentPath, entry.name), "utf8");
  }
  return files;
}

/** Where a difference is: the message up to its first colon. */
const places = (differences: readonly string[]): string[] => differences.map((each) => each.slice(0, each.indexOf(": ")));

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

describe("what the parity test says when the content drifts", () => {
  it("names the lesson, the block's place and its kind for each change to a copy of the course", () => {
    const files = contentFiles();
    let text = files[T0] as string;
    for (const [from, to] of CHANGES) {
      expect(text.split(from), from).toHaveLength(2);
      text = text.replace(from, to);
    }
    const root = writeRoot({ ...files, [T0]: text }, readFileSync("package.json", "utf8"));
    roots.push(root);

    expect(places(manifestDifferences(readManifest(), manifestFromContent(loadCourse(root))))).toEqual([
      "lesson t0, teach block 1 (small)",
      "lesson t0, link 1 (https)",
      "lesson t0, step t0-s1, title",
      "lesson t0, step t0-s1, item 2 (check)",
      "lesson t0, step t0-s3, item 1 (command)",
      "lesson t0, step t0-s3, fix",
      "lesson t0, file f-t0-4, bytes",
      "lesson t0, file f-t0-4, sha256",
      "lesson t0, file f-t0-5, sha256",
    ]);
  });

  it("names a missing lesson, a changed total and a changed page block", () => {
    const manifest = readManifest();
    const whole = contentPart(manifest);
    const about = [...whole.pages.about];
    about[2] = "paragraph:0000";
    const short = { ...whole, totals: { ...whole.totals, lessons: 64 }, lessons: whole.lessons.filter((lesson) => lesson.id !== "w5"), pages: { ...whole.pages, about } };

    const differences = manifestDifferences(manifest, short);
    expect(places(differences)).toEqual(["totals, lessons", "lesson ids", "page about, block 3 (paragraph)"]);
    expect(differences[0]).toBe("totals, lessons: the manifest has 65, the content has 64");
  });

  it("names a block that is missing on one side, and says which side has nothing", () => {
    const whole = contentPart(readManifest());
    const m1 = whole.lessons.find((lesson) => lesson.id === "m1");
    const last = m1?.teach.at(-1) ?? "";
    const lessons = whole.lessons.map((lesson) => (lesson === m1 ? { ...lesson, teach: lesson.teach.slice(0, -1), steps: lesson.steps.slice(0, -1) } : lesson));

    const differences = manifestDifferences(whole, { ...whole, lessons });
    expect(places(differences)).toEqual([`lesson m1, teach block ${m1?.teach.length} (${last.slice(0, last.indexOf(":"))})`, "lesson m1, step ids"]);
    expect(differences[0]).toMatch(/the content has nothing$/);
  });

  it("finds nothing when the 2 sides are equal, source and hero included", () => {
    const manifest = readManifest();
    expect(manifestDifferences(manifest, structuredClone(manifest))).toEqual([]);
    expect(manifestDifferences(manifest, { ...manifest, hero: "0", source: { ...manifest.source, bytes: 1 } })).toHaveLength(2);
  });
});
