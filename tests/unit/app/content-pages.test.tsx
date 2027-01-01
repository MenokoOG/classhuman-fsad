// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import AboutPage, { metadata as aboutMetadata } from "@/app/about/page";
import FinderPage, { metadata as finderMetadata } from "@/app/find/page";
import TestedPage, { metadata as testedMetadata } from "@/app/tested/page";
import { course, headingLevels, headingsInOrder, hrefs, pageDom, plain, textOf, texts } from "./support/render-page";

describe("the finder page", () => {
  const page = pageDom(<FinderPage />);

  it("is titled with the page file's title, and marks its own link in the header", () => {
    expect(finderMetadata).toEqual({ title: "Pick a problem" });
    expect(texts(page, "main h1")).toEqual([course.finder.title]);
    expect(texts(page, "header.site-header [aria-current=page]")).toEqual(["Find a topic"]);
  });

  it("sits on the finder's own band, with the page file's intro", () => {
    expect(page.querySelector("main#main")?.className).toBe("band finder-band");
    expect(textOf(page.querySelector("main h1 + p"))).toBe(plain(course.finder.intro));
  });

  it("has a chip for each of the 36 situations, the first one picked", () => {
    const chips = [...page.querySelectorAll("main .finder-chips button")];
    expect(chips.map((chip) => chip.textContent)).toEqual(course.finder.situations.map((situation) => situation.text));
    expect(chips).toHaveLength(36);
    expect(chips.map((chip) => chip.getAttribute("aria-pressed")).filter((pressed) => pressed === "true")).toHaveLength(1);
    expect(chips[0]?.getAttribute("aria-pressed")).toBe("true");
  });

  it("lists every situation with its hits for a reader with scripts off, each hit linked by its lesson's own label", () => {
    expect(page.querySelectorAll("main .finder-results section")).toHaveLength(36);
    const hits = course.finder.situations.flatMap((situation) => situation.hits);
    expect(hrefs(page, "main .finder-results a")).toEqual(hits.map((hit) => `/lessons/${hit.lessonId}/`));
    expect(page.querySelector("main .finder-results")?.getAttribute("aria-live")).toBe("polite");
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
  });
});

describe("the tested page", () => {
  const page = pageDom(<TestedPage />);

  it("is titled with the page file's title, and marks its own link in the header", () => {
    expect(testedMetadata).toEqual({ title: "What was tested, and what was not" });
    expect(texts(page, "main h1")).toEqual([course.pages.tested.title]);
    expect(texts(page, "header.site-header [aria-current=page]")).toEqual(["Tested"]);
  });

  it("sits on its own band, and shows the page as written, with what wasn't tested", () => {
    expect(page.querySelector("main#main")?.className).toBe("band tested-band");
    expect(texts(page, "main h2")).toEqual(["Every Python lesson, in order", "TypeScript", "Local models, live", "Break-it steps", "Not tested"]);
    expect(page.querySelectorAll("main .wrap > *")).toHaveLength(course.pages.tested.blocks.length + 1);
    expect(textOf(page.querySelector("main"))).toContain("No live call to Claude, AWS, Azure or Google Cloud.");
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
  });
});

describe("the about page", () => {
  const page = pageDom(<AboutPage />);

  it("is titled with the page file's title, and marks its own link in the header", () => {
    expect(aboutMetadata).toEqual({ title: "Who made this" });
    expect(texts(page, "main h1")).toEqual([course.pages.about.title]);
    expect(texts(page, "header.site-header [aria-current=page]")).toEqual(["About"]);
  });

  it("sits on its own band, with the copyright line, the license line and the whole note about the companies", () => {
    expect(page.querySelector("main#main")?.className).toBe("band about-band");
    const lines = texts(page, "main p");
    expect(lines).toHaveLength(course.pages.about.blocks.length);
    expect(lines).toContain("Copyright 2026 classHuman AI LLC.");
    expect(lines).toContain("Code and course content are licensed under the Apache License, Version 2.0.");
    expect(lines.at(-1)).toMatch(/^This is an independent course\. .* The settlement, its crew and its faults are invented\.$/);
  });
});
