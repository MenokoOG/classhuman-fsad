import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { showLine, textLines, trackedFiles } from "./support/tracked-files";
import type { TextLine } from "./support/tracked-files";

/** Where the builder's own words live. Lesson text under `content/` is the owner's, and isn't held to the voice rules. */
const BUILDER_TEXT = ["src/", "scripts/", "public/", "docs/", "README.md", "CHANGELOG.md", "SECURITY.md"];
const ALLOWLIST = "tests/integration/outpost-allowlist.json";

interface Allowed { readonly file: string; readonly text: string; readonly why: string }

const matching = (lines: readonly TextLine[], pattern: RegExp): string[] => lines.filter((each) => pattern.test(each.text)).map(showLine);

describe("what the scans read", () => {
  it("is the repo's own files, and never a build folder or a private one", () => {
    const files = trackedFiles();
    expect(files).toContain("package.json");
    expect(files).toContain("content/course.md");
    expect(files).toContain(ALLOWLIST);
    expect(files.filter((path) => /^(?:node_modules|out|\.next|coverage|\.sdlc|\.tools|log)\//.test(path))).toEqual([]);
    expect(textLines("src/").length).toBeGreaterThan(1000);
    expect(textLines("README.md").every((each) => each.file === "README.md")).toBe(true);
  });
});

describe("no inline styles, and no call that would touch another site's data", () => {
  it("has no style attribute and no style element in src/", () => {
    expect(matching(textLines("src/"), /style=|<style/)).toEqual([]);
  });

  it("never clears all of localStorage, and never lists or deletes caches, in src/ or scripts/", () => {
    expect(matching(textLines("src/", "scripts/"), /localStorage\.clear|caches\.keys|caches\.delete/)).toEqual([]);
  });
});

describe('the word "Outpost"', () => {
  const WORD = /outpost/gi;
  const { entries } = JSON.parse(readFileSync(ALLOWLIST, "utf8")) as { entries: readonly Allowed[] };
  // The allowlist names every allowed use, so it is the 1 file the scan doesn't read.
  const hits = textLines().filter((each) => each.file !== ALLOWLIST && each.text.search(WORD) !== -1);

  /** True when every use of the word on this line sits inside a text the allowlist gives for its file. */
  function isAllowed(hit: TextLine): boolean {
    const allowed = entries.filter((entry) => entry.file === hit.file).flatMap((entry) => {
      const spans: (readonly [number, number])[] = [];
      for (let at = hit.text.indexOf(entry.text); at !== -1; at = hit.text.indexOf(entry.text, at + 1)) spans.push([at, at + entry.text.length]);
      return spans;
    });
    return [...hit.text.matchAll(WORD)].every((use) => allowed.some(([from, to]) => use.index >= from && use.index + use[0].length <= to));
  }

  it("appears only where the allowlist says, by file and text", () => {
    // A new use fails here. Take the word out, or add the file and the exact text to the allowlist with the reason.
    expect(hits.filter((hit) => !isAllowed(hit)).map(showLine)).toEqual([]);
  });

  it("has no allowlist entry that matches nothing, and none without the word or a reason", () => {
    const lines = textLines();
    const stale = entries.filter((entry) => !lines.some((each) => each.file === entry.file && each.text.includes(entry.text)));
    expect(stale).toEqual([]);
    expect(entries.filter((entry) => entry.text.search(WORD) === -1 || entry.why.trim() === "")).toEqual([]);
    expect(new Set(entries.map((entry) => `${entry.file}\n${entry.text}`)).size).toBe(entries.length);
  });

  it("is in the course text in 4 places, as the owner wrote it", () => {
    expect(hits.filter((hit) => hit.file.startsWith("content/")).map((hit) => hit.file)).toEqual([
      "content/course.md",
      "content/pages/about.md",
      "content/pages/exam-maps.md",
      "content/pages/home.md",
    ]);
  });
});

describe("how the course is described", () => {
  const PHRASE = /open[ -]source/i;

  it("is never called open source in the builder's text", () => {
    expect(matching(textLines(...BUILDER_TEXT), PHRASE)).toEqual([]);
  });

  it("holds the phrase twice in the course text, both in lesson w5, about an SDK from AWS", () => {
    const hits = textLines("content/").filter((each) => PHRASE.test(each.text));
    expect(hits.map((hit) => hit.file)).toEqual(Array(2).fill("content/stages/07-north-relay/lessons/w5.md"));
    expect(hits.every((hit) => hit.text.includes("Strands Agents"))).toBe(true);
  });
});

describe("the voice rules, in the builder's text", () => {
  /** The banned words, as stems: `leverag` also finds "leveraged". */
  const STEMS = [
    "delv", "leverag", "robust", "seamless", "unlock", "crucial", "pivotal", "foster", "enhanc", "realm", "tapestr", "paradigm", "intricate",
    "transformative", "holistic", "vibrant", "testament", "underscor", "showcas", "elevat", "empower", "streamlin", "synerg", "cutting-edge",
    "game-chang", "embark", "bustling", "nestled", "meticulous", "boasts", "garner", "interplay", "commendable", "unparalleled", "ever-evolving",
    "additionally", "furthermore", "moreover",
  ];
  /** 4 words that are banned as figures of speech only. They're matched as whole words, so "navigation" passes. */
  const FIGURES = ["landscapes?", "navigat(?:e|es|ed|ing)", "journeys?", "harness(?:es|ed|ing)?"];
  const BANNED = new RegExp(`\\b(?:(?:${STEMS.join("|")})\\w*|(?:${FIGURES.join("|")})\\b)`, "gi");
  const DEAD_PHRASES = [
    "it's important to note", "it's worth noting", "let's dive in", "moving forward", "in today's fast-paced world", "at the end of the day",
    "i hope this helps", "great question", "certainly!", "in conclusion", "serves as", "stands as", "plays a vital role",
  ];
  /** A literal use of a word from the figures list: the file, and the text around the word. Each needs its reason. */
  const LITERAL_USES: readonly { readonly file: string; readonly text: string; readonly why: string }[] = [
    { file: "scripts/service-worker-template.js", text: 'request.mode === "navigate"', why: "the Fetch API's own name for a page load" },
  ];
  const lines = textLines(...BUILDER_TEXT);
  const literal = (hit: TextLine): boolean => LITERAL_USES.some((use) => use.file === hit.file && hit.text.includes(use.text));

  it("has no em dash and no en dash, and neither has the course text", () => {
    expect(matching(textLines(...BUILDER_TEXT, "content/"), /[\u2013\u2014]/)).toEqual([]);
  });

  it("has no banned word", () => {
    // A banned word is sometimes the right word. When a use is literal, add it to LITERAL_USES with the reason.
    const found = lines.filter((each) => !literal(each)).flatMap((each) => [...each.text.matchAll(BANNED)].map((word) => `${word[0]} in ${showLine(each)}`));
    expect(found).toEqual([]);
  });

  it("has no dead phrase", () => {
    const found = lines.flatMap((each) => DEAD_PHRASES.filter((phrase) => each.text.toLowerCase().includes(phrase)).map((phrase) => `"${phrase}" in ${showLine(each)}`));
    expect(found).toEqual([]);
  });

  it("still needs every literal use it lists", () => {
    expect(LITERAL_USES.filter((use) => !lines.some((each) => each.file === use.file && each.text.includes(use.text)))).toEqual([]);
  });

  it("finds the words when they are there", () => {
    const find = (text: string): string[] => [...text.matchAll(BANNED)].map((word) => word[0]);
    expect(find("We leveraged a robust, cutting-edge pipeline. Moreover, it showcases synergy.")).toEqual(["leveraged", "robust", "cutting-edge", "Moreover", "showcases", "synergy"]);
    expect(find("Navigate the landscape on your journey, and harness it.")).toEqual(["Navigate", "landscape", "journey", "harness"]);
    expect(find("The navigation strip and the navigator object are fine. So is a test harness? No: harness is matched.")).toEqual(["harness", "harness"]);
  });
});
