import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { describe, expect, it } from "vitest";
import { loadCourse } from "@/content/load-course";
import { courseLessons } from "@/content/walk-course";
import { blockCode } from "./content-blocks";
import { lessonCode, manifestFromContent } from "./manifest-from-content";
import { manifestDifferences } from "./manifest-diff";
import { readSourcePage } from "./manifest-from-html";
import { contentPart, readManifest } from "./read-manifest";

const course = loadCourse();
const manifest = readManifest();
const fromSource = contentPart(manifest);
const fromContent = manifestFromContent(course);

describe("the content against the manifest made from the source page", () => {
  it("has the same totals", () => {
    expect(fromContent.totals).toEqual({ stages: 9, lessons: 65, steps: 296, breakSteps: 58, criteria: 187, reveals: 97, files: 247, notTested: 37, commands: 364, httpsLinks: 179, courseLinks: 88, fileRefs: 247 });
    expect(fromContent.totals).toEqual(manifest.totals);
  });

  it("has the same 65 lessons in the same order", () => {
    expect(fromContent.lessons.map((lesson) => lesson.id)).toEqual(manifest.lessons.map((lesson) => lesson.id));
    expect(fromContent.lessons).toHaveLength(65);
  });

  it("differs nowhere: titles, step titles, checks, fixes, criteria, links, commands and files", () => {
    expect(manifestDifferences(manifest, fromContent)).toEqual([]);
  });

  it("equals the manifest value for value", () => {
    expect(fromContent).toEqual(fromSource);
  });

  it("pins every reference file by its byte count and hash", () => {
    const files = courseLessons(course).flatMap((lesson) => lesson.files);
    const pinned = manifest.lessons.flatMap((lesson) => lesson.files);
    expect(files.map((file) => [file.id, Buffer.byteLength(file.code, "utf8")])).toEqual(pinned.map((file) => [file.id, file.bytes]));
    expect(pinned).toHaveLength(247);
  });
});

const sourcePath = process.env.FSAD_SOURCE_HTML ?? "";
if (sourcePath === "") {
  // Written straight to stderr: the default reporter hides console lines from a file that passes.
  process.stderr.write("parity: FSAD_SOURCE_HTML isn't set, so the source page isn't read again here. The committed manifest stands in for it.\n");
}

/** The 6 character references the source page uses, and how often. Counted in the page itself. */
const REFERENCES = { "&gt;": 1366, "&amp;": 228, "&lt;": 208, "&quot;": 48, "&#8209;": 1, "&#39;": 1 };

describe.skipIf(sourcePath === "")("the source page, read again by a second reader", () => {
  const read = () => readSourcePage(readFileSync(sourcePath), basename(sourcePath));

  it("gives the committed manifest, the page's own hash included", () => {
    const { manifest: fromHtml } = read();
    expect(manifestDifferences(manifest, fromHtml, ["the manifest", "the source page"])).toEqual([]);
    expect(fromHtml).toEqual(manifest);
  });

  it("gives what the content gives", () => {
    const fromHtml = contentPart(read().manifest);
    expect(manifestDifferences(fromHtml, fromContent, ["the source page", "the content"])).toEqual([]);
    expect(fromContent).toEqual(fromHtml);
  });

  it("holds every code block of the content, byte for byte after 1 decode", () => {
    const page = read();
    let compared = 0;
    for (const lesson of courseLessons(course)) {
      const inContent = lessonCode(lesson);
      expect(inContent, `lesson ${lesson.id}`).toEqual(page.lessonCode.get(lesson.id));
      compared += inContent.length;
    }
    const setupPage = blockCode(course.pages.setup.blocks);
    expect(setupPage, "the setup page").toEqual(page.setupPageCode);
    expect(compared + setupPage.length).toBe(678);
    expect(page.lessonCode.size).toBe(65);
  });

  it("uses exactly the 6 character references this reader knows", () => {
    expect(Object.fromEntries(read().references)).toEqual(REFERENCES);
  });

  it("has the course's title and description, and the 4 page titles the manifest has no place for", () => {
    const page = read();
    expect(course.title).toBe(page.title);
    expect(course.description).toBe(page.description);
    const { laws, tested, about } = course.pages;
    expect({ laws: laws.title, "exam-maps": course.pages["exam-maps"].title, tested: tested.title, about: about.title }).toEqual(page.pageTitles);
    expect(course.pages.setup.title).toBeNull();
  });
});
