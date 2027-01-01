// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import LessonPage, { dynamicParams, generateMetadata, generateStaticParams } from "@/app/lessons/[lessonId]/page";
import { course, headingLevels, headingsInOrder, hrefs, lessons, pageDom, pageMarkup, plain, textOf, texts } from "./support/render-page";

const params = (lessonId: string) => ({ params: Promise.resolve({ lessonId }) });
const markup = async (lessonId: string): Promise<string> => pageMarkup(await LessonPage(params(lessonId)));
const dom = async (lessonId: string): Promise<HTMLElement> => pageDom(await LessonPage(params(lessonId)));

describe("the lesson route", () => {
  it("builds 1 page per lesson, in course order, and no page for any other id", () => {
    expect(generateStaticParams()).toEqual(lessons.map((lesson) => ({ lessonId: lesson.id })));
    expect(generateStaticParams()).toHaveLength(65);
    expect(dynamicParams).toBe(false);
  });

  it("titles each page with the lesson's title", async () => {
    expect(await generateMetadata(params("m1"))).toEqual({ title: "Model and runtime" });
    expect(await generateMetadata(params("capstone"))).toEqual({ title: lessons.find((lesson) => lesson.id === "capstone")?.title });
  });

  it("stops the build for a lesson the course doesn't have", async () => {
    await expect(LessonPage(params("nope"))).rejects.toThrow(/nope/);
    await expect(generateMetadata(params("nope"))).rejects.toThrow(/nope/);
  });
});

describe("lesson m1, as built", async () => {
  const html = await markup("m1");
  const page = await dom("m1");
  const lesson = lessons.find((each) => each.id === "m1");
  if (!lesson) throw new Error("the course has no lesson m1");

  it("writes the title as an h1 with no attributes and gives the first step its id, so a deploy check can look for both", () => {
    expect(html).toContain("<h1>Model and runtime</h1>");
    expect(html).toContain('id="m1-s1"');
  });

  it("has the site header, the lesson strip with this lesson marked, then 1 main in the stage's color", () => {
    const order = [...page.querySelectorAll("header.site-header, nav.lesson-nav, main")].map((each) => each.tagName);
    expect(order).toEqual(["HEADER", "NAV", "MAIN"]);
    expect(page.querySelectorAll("nav.lesson-nav a")).toHaveLength(65);
    expect(hrefs(page, "nav.lesson-nav a[aria-current=page]")).toEqual(["/lessons/m1/"]);
    expect(page.querySelector("main#main")?.className).toBe("lesson-page stage-wake-the-rookery");
  });

  it("shows the header, the 2 columns and the reference files, in that order", () => {
    const parts = [...page.querySelectorAll("main .lesson-head, main .lesson-cols, main .reference-files, main nav.pager")].map((each) => each.className.split(" ")[0]);
    expect(parts).toEqual(["lesson-head", "lesson-cols", "reference-files", "pager"]);
    expect(textOf(page.querySelector(".lesson-cols .lede"))).toBe(plain(lesson.lede));
    expect(page.querySelectorAll(".steps li.step")).toHaveLength(lesson.steps.flatMap((block) => (block.kind === "steps" ? block.steps : [])).length);
    expect([...page.querySelectorAll(".reference-files figure")].map((figure) => figure.id)).toEqual(lesson.files.map((file) => file.id));
    expect(textOf(page.querySelector(".lesson-head .box-count"))).toBe("0 of 8 boxes ticked");
    expect(textOf(page.querySelector(".lesson-head label"))).toBe("Done");
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
    expect(texts(page, "main h2").at(-1)).toBe("Reference code: read it whole, then type it");
  });

  it("links the lesson before and the lesson after", () => {
    expect([...page.querySelectorAll("nav.pager a")].map((link) => [textOf(link), link.getAttribute("href")])).toEqual([
      ["Previous lesson 0 Setup in bash", "/lessons/setup/"],
      ["Next lesson 2 Agent loop and orchestration", "/lessons/m2/"],
    ]);
    expect(page.querySelector("nav.pager")?.getAttribute("aria-label")).toBe("Lessons before and after");
  });
});

describe("lesson pages at the edges of the course", () => {
  it("leads across a stage border, in both directions", async () => {
    expect(hrefs(await dom("a8"), "nav.pager a")).toEqual(["/lessons/m7/", "/lessons/l1/"]);
  });

  it("has no link back on the first lesson and no link on from the last", async () => {
    expect(hrefs(await dom("setup"), "nav.pager a")).toEqual(["/lessons/m1/"]);
    expect(hrefs(await dom("g8"), "nav.pager a")).toEqual(["/lessons/g7/"]);
  });

  it("shows no reference section for the 2 lessons with no files", async () => {
    expect(lessons.filter((lesson) => lesson.files.length === 0).map((lesson) => lesson.id)).toEqual(["f0", "g0"]);
    for (const id of ["f0", "g0"]) {
      const page = await dom(id);
      expect(page.querySelector(".reference-files")).toBeNull();
      expect(headingsInOrder(headingLevels(page))).toBe(true);
    }
  });

  it("colors the largest lesson and the capstone by their own stages, with headings in order", async () => {
    for (const id of ["w6", "capstone"]) {
      const page = await dom(id);
      const stage = course.stages.find((each) => each.lessons.some((lesson) => lesson.id === id));
      expect(page.querySelector("main")?.className).toBe(`lesson-page stage-${stage?.id}`);
      expect(headingsInOrder(headingLevels(page))).toBe(true);
    }
  });
});
