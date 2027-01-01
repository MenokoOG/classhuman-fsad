import { describe, expect, it } from "vitest";
import HowItWorksPage, { metadata } from "@/app/how-it-works/page";
import { TRAINER_NOTES_KEY } from "@/components/providers/trainer-notes-provider";
import { courseCounts } from "@/content/course-counts";
import { webCryptoSha256 } from "@/lib/sha256";
import { buildExampleProgressFile } from "@/progress-file/example-progress-file";
import { parseProgressFile } from "@/progress-file/parse-progress";
import { HEADER_KEYS } from "@/progress-file/progress-file-format";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import { course, headingLevels, headingsInOrder, hrefs, index, pageDom, textOf, texts } from "../support/render-page";

const page = pageDom(await HowItWorksPage());
const words = textOf(page.querySelector("main"));
const example = await buildExampleProgressFile(index, course.version);

describe("the how-it-works page", () => {
  it("is titled How it works, and marks its own link in the header", () => {
    expect(metadata.title).toBe("How it works");
    expect(texts(page, "main h1")).toEqual(["How it works"]);
    expect(texts(page, "header.site-header [aria-current=page]")).toEqual(["How it works"]);
    expect(page.querySelectorAll("main#main")).toHaveLength(1);
  });

  it("covers the course, saving, the progress file, offline use, trainer notes and what is never sent", () => {
    expect(texts(page, "main h2")).toEqual([
      "What the course holds",
      "How your progress is saved",
      "The progress file",
      "Working offline",
      "Trainer notes",
      "What the site never sends",
    ]);
    expect(headingsInOrder(headingLevels(page))).toBe(true);
  });

  it("takes every count from the content", () => {
    const counts = courseCounts(course);
    expect(words).toContain(`${counts.stages} stages and ${counts.lessons} lessons`);
    expect(words).toContain(`${counts.steps} steps in all, and ${counts.breakSteps} of them break something on purpose`);
    expect(words).toContain(`${counts.criteria} boxes under "You're done when"`);
    expect(words).toContain(`${counts.reveals} answers`);
    expect(words).toContain(`${counts.files} reference files`);
    expect(words).toContain(`${counts.notTested} "Not tested" lines`);
  });

  it("names the 2 storage names the site uses, from the code that uses them", () => {
    expect(texts(page, "main code")).toEqual(expect.arrayContaining([PROGRESS_STORAGE_KEY, TRAINER_NOTES_KEY]));
  });
});

describe("the progress file part", () => {
  const figure = page.querySelector("main figure.code-box");

  it("shows a real file, written by the code that writes a download", () => {
    expect(figure?.querySelector("figcaption code")?.textContent).toBe(example.fileName);
    expect(figure?.querySelector("pre")?.textContent).toBe(example.text);
    expect(example.fileName).toBe("fsad-progress-2026-12-31.md");
  });

  it("shows a file the site accepts", async () => {
    const hash = webCryptoSha256();
    if (!hash) throw new Error("no Web Crypto in this test run");
    const read = await parseProgressFile(new TextEncoder().encode(figure?.querySelector("pre")?.textContent ?? ""), { hash, course: index });
    expect(read.ok && read.state.completedLessons).toEqual(["setup"]);
    expect(read.ok && read.state.doneSteps).toEqual(["setup-s1"]);
  });

  it("puts the format under the anchor the progress page links", () => {
    expect(textOf(page.querySelector("main h3#file-format"))).toBe("The file format");
    expect(figure?.compareDocumentPosition(page.querySelector("#file-format") as Node)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("lists the header keys and the sections in file order, from the format's own constants", () => {
    expect(words).toContain(`The header is ${HEADER_KEYS.length} lines between two --- lines, in this order: format, formatVersion, courseId, courseVersion, appVersion, exportedAt and checksum.`);
    expect(words).toContain("The 3 sections come in this order: Completed lessons, Steps done and Criteria met.");
    expect(words).toContain("This course reads version 1 only.");
    expect(words).toContain("larger than 1 MB");
  });

  it("links the progress page, where the file is made and used", () => {
    expect(hrefs(page, "main a")).toEqual(["/progress/"]);
  });
});
