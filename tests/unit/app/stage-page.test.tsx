// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import StagePage, { dynamicParams, generateMetadata, generateStaticParams } from "@/app/stages/[stageId]/page";
import { course, headingLevels, headingsInOrder, hrefs, pageDom, pageMarkup, plain, textOf, texts } from "./support/render-page";

const params = (stageId: string) => ({ params: Promise.resolve({ stageId }) });
const dom = async (stageId: string): Promise<HTMLElement> => pageDom(await StagePage(params(stageId)));

describe("the stage route", () => {
  it("builds 1 page per stage, in course order, and no page for any other id", () => {
    expect(generateStaticParams()).toEqual(course.stages.map((stage) => ({ stageId: stage.id })));
    expect(generateStaticParams()).toHaveLength(9);
    expect(dynamicParams).toBe(false);
  });

  it("titles each page with the stage's title", async () => {
    expect(await generateMetadata(params("wake-the-rookery"))).toEqual({ title: "Wake the rookery" });
  });

  it("stops the build for a stage the course doesn't have", async () => {
    await expect(StagePage(params("nope"))).rejects.toThrow(/nope/);
  });
});

describe("the first stage's page, as built", async () => {
  const html = pageMarkup(await StagePage(params("wake-the-rookery")));
  const page = await dom("wake-the-rookery");
  const [stage] = course.stages;
  if (!stage) throw new Error("the course has no stage");

  it("writes the title as an h1 with no attributes, so a deploy check can look for the exact text", () => {
    expect(html).toContain("<h1>Wake the rookery</h1>");
  });

  it("has the site header, the lesson strip with no lesson marked, then 1 main in the stage's color", () => {
    const order = [...page.querySelectorAll("header.site-header, nav.lesson-nav, main")].map((each) => each.tagName);
    expect(order).toEqual(["HEADER", "NAV", "MAIN"]);
    expect(page.querySelectorAll("nav.lesson-nav a")).toHaveLength(65);
    expect(page.querySelector("nav.lesson-nav [aria-current]")).toBeNull();
    expect(page.querySelector("main#main")?.className).toBe("course-stage stage-wake-the-rookery");
  });

  it("shows the stage's subject, title and label on its color, then its 3 paragraphs", () => {
    const top = page.querySelector("main .course-stage-top");
    expect(texts(top as Element, "p, h1")).toEqual([stage.subject, stage.title, stage.label]);
    expect(texts(page, ".course-stage-facts p")).toEqual([
      plain(stage.blurb),
      `After this you can: ${plain(stage.afterThis)}`,
      `Show your lead: ${plain(stage.showYourLead)}`,
    ]);
    expect(textOf(page.querySelector("main .stage-count"))).toBe("0 of 9 done");
  });

  it("lists the stage's lessons in order: a link with the badge and title, then the lede and the box count", () => {
    const rows = [...page.querySelectorAll("main ol.lesson-rows > li")];
    expect(rows).toHaveLength(stage.lessons.length);
    expect(rows.map((row) => row.querySelector("a")?.getAttribute("href"))).toEqual(stage.lessons.map((lesson) => `/lessons/${lesson.id}/`));
    expect(rows.map((row) => textOf(row.querySelector(".lesson-row-badge")))).toEqual(stage.lessons.map((lesson) => lesson.badge));
    expect(rows.map((row) => textOf(row.querySelector(".lesson-row-title")))).toEqual(stage.lessons.map((lesson) => lesson.title));
    expect(rows.map((row) => textOf(row.querySelector(".lesson-row-lede")))).toEqual(stage.lessons.map((lesson) => plain(lesson.lede)));
    expect(textOf(rows[1]?.querySelector(".box-count"))).toBe("0 of 8 boxes ticked");
  });

  it("names each lesson link for a screen reader once, with the words a done mark adds to", () => {
    const link = page.querySelector("main ol.lesson-rows a");
    expect(link?.querySelector(".visually-hidden")?.textContent).toBe("Lesson 0, Setup in bash");
    expect([...(link?.querySelectorAll("[aria-hidden=true]") ?? [])].map((part) => part.textContent)).toEqual(["0", "Setup in bash"]);
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
    expect(texts(page, "main h2")).toEqual(["Lessons"]);
  });

  it("links the next stage, and no stage before the first", () => {
    expect([...page.querySelectorAll("nav.pager a")].map((link) => [textOf(link), link.getAttribute("href")])).toEqual([
      ["Next stage Live without Earth", "/stages/live-without-earth/"],
    ]);
  });
});

describe("the other stage pages", () => {
  it("each list their own lessons, and link the stages on both sides", async () => {
    for (const [at, stage] of course.stages.entries()) {
      const page = await dom(stage.id);
      expect(hrefs(page, "main ol.lesson-rows > li > a")).toEqual(stage.lessons.map((lesson) => `/lessons/${lesson.id}/`));
      const around = [course.stages[at - 1], course.stages[at + 1]].flatMap((each) => (each ? [`/stages/${each.id}/`] : []));
      expect(hrefs(page, "nav.pager a")).toEqual(around);
    }
  });

  it("marks a small badge, so 3 characters fit the circle", async () => {
    const page = await dom("open-the-earth-link");
    const small = course.stages.flatMap((stage) => stage.lessons).filter((lesson) => lesson.badgeSmall && lesson.stageId === "open-the-earth-link");
    expect(page.querySelectorAll(".lesson-row-badge-small")).toHaveLength(small.length);
  });
});
