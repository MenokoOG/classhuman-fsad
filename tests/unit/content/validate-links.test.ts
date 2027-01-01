import { describe, expect, it } from "vitest";
import type { Course, Inline, LinkTarget, Step } from "@/content/types";
import { validateLinks } from "@/content/validate-links";
import { blockOf, lessonOf, smallCourse } from "../../fixtures/course/small-course";
import type { Draft } from "../../fixtures/course/small-course";

const M1 = "content/stages/01-wake-the-rookery/lessons/m1.md";
const link = (target: LinkTarget): Draft<Inline> => ({ kind: "link", target, children: [{ kind: "text", text: "a link" }] });

/** The small course with `target` linked from the first paragraph of lesson m1 (file line 17). */
function linked(target: LinkTarget): string[] {
  const course = smallCourse();
  blockOf(lessonOf(course, "m1").teach, "paragraph").text.push(link(target));
  return validateLinks(course as Course).map((error) => error.message);
}

describe("validateLinks", () => {
  it("passes the small course, which holds every target form", () => {
    expect(validateLinks(smallCourse() as Course)).toEqual([]);
  });

  it("V10: a lesson target exists", () => {
    expect(linked({ kind: "lesson", lessonId: "m9" })).toEqual([`${M1}:17: V10: the link lesson:m9 names no lesson`]);
  });

  it("V11: a file target exists", () => {
    expect(linked({ kind: "file", fileId: "f-m1-2" })).toEqual([`${M1}:17: V11: the link file:f-m1-2 names no reference file`]);
  });

  it.each([
    [{ kind: "page", pageId: "exam-maps", anchor: "exam-gcp" }, 'the link page:exam-maps#exam-gcp names an anchor that page doesn\'t declare'],
    [{ kind: "page", pageId: "home", anchor: "top" }, 'the link page:home#top names an anchor that page doesn\'t declare'],
    [{ kind: "page", pageId: "finder", anchor: "exam-aws" }, 'the link page:finder#exam-aws names an anchor that page doesn\'t declare'],
    [{ kind: "page", pageId: "glossary" as "about", anchor: null }, "the link page:glossary names no page"],
  ] as const)("V12: a page target exists and declares its anchor: %j", (target, detail) => {
    expect(linked(target)).toEqual([`${M1}:17: V12: ${detail}`]);
  });

  it.each([
    { kind: "page", pageId: "home", anchor: null },
    { kind: "page", pageId: "home", anchor: "path" },
    { kind: "page", pageId: "home", anchor: "rules" },
    { kind: "page", pageId: "home", anchor: "setup" },
    { kind: "page", pageId: "exam-maps", anchor: null },
    { kind: "page", pageId: "exam-maps", anchor: "exam-aws" },
    { kind: "page", pageId: "finder", anchor: null },
  ] as const)("V12: accepts %j", (target) => {
    expect(linked(target)).toEqual([]);
  });

  it.each(["http://example.com/", "https://", "https://example.com/a b", "https://example.com/(x)", 'https://example.com/"x"', "javascript:alert(1)"])("V13: rejects the url %j", (url) => {
    expect(linked({ kind: "https", url })).toEqual([`${M1}:17: V13: "${url}" isn't an https link this course allows`]);
  });

  it("finds a bad link wherever text sits, and names the line", () => {
    const course = smallCourse();
    const bad = (id: string): Draft<Inline> => link({ kind: "lesson", lessonId: id });
    const setup = lessonOf(course, "setup");
    course.home.pathIntro.push(bad("home"));
    course.finder.intro.push(bad("finder"));
    (course.stages[0] as Draft<Course>["stages"][number]).afterThis.push(bad("stage"));
    setup.lede.push(bad("lede"));
    (blockOf(setup.teach, "list").items[1] as Draft<Inline>[]).push(bad("list"));
    ((blockOf(setup.teach, "table").rows[1] as { cells: Draft<Inline>[][] }).cells[0] as Draft<Inline>[]).push(bad("cell"));
    (blockOf(setup.teach, "table").rows[0] as { text: Draft<Inline>[] }).text.push(bad("group"));
    (blockOf(setup.teach, "table").head[0] as Draft<Inline>[]).push(bad("head"));
    (blockOf(setup.teach, "facts").rows[2] as { text: Draft<Inline>[] }).text.push(bad("fact"));
    blockOf(setup.teach, "note").text.push(bad("note"));
    blockOf(setup.teach, "reveal").answer.push(bad("answer"));
    blockOf(setup.teach, "quote").text.push(bad("quote"));
    blockOf(setup.teach, "small").text.push(bad("small"));
    (blockOf(setup.teach, "docs").items[0] as { link: Draft<Inline> }).link = bad("docs");
    (blockOf(setup.steps, "criteria").items[0] as { text: Draft<Inline>[] }).text.push(bad("criterion"));
    const steps = blockOf(setup.steps, "steps").steps;
    const first = steps[0] as Draft<Step>;
    const second = steps[1] as Draft<Step>;
    first.fix.push(bad("fix"));
    for (const item of first.items) if (item.kind === "check") item.text.push(bad("check"));
    for (const item of second.items) if (item.kind === "reveal") item.question.push(bad("question"));
    course.pages.laws.blocks.push({ kind: "paragraph", text: [bad("page")], line: 12 });

    const SETUP = "content/stages/01-wake-the-rookery/lessons/setup.md";
    expect(validateLinks(course as Course).map((error) => `${error.file}:${error.line} ${error.detail.split(" ")[2]}`)).toEqual([
      "content/pages/finder.md:7 lesson:finder",
      "content/pages/home.md:13 lesson:home",
      "content/pages/laws.md:12 lesson:page",
      `${SETUP}:10 lesson:lede`,
      `${SETUP}:17 lesson:small`,
      `${SETUP}:22 lesson:docs`,
      `${SETUP}:28 lesson:fact`,
      `${SETUP}:31 lesson:head`,
      `${SETUP}:33 lesson:group`,
      `${SETUP}:34 lesson:cell`,
      `${SETUP}:37 lesson:note`,
      `${SETUP}:45 lesson:answer`,
      `${SETUP}:48 lesson:list`,
      `${SETUP}:50 lesson:quote`,
      `${SETUP}:75 lesson:check`,
      `${SETUP}:77 lesson:fix`,
      `${SETUP}:81 lesson:question`,
      `${SETUP}:90 lesson:criterion`,
      "content/stages/01-wake-the-rookery/stage.md:18 lesson:stage",
    ]);
  });

  it("falls back to the block's own line, or the file, for text no parser placed", () => {
    const course = smallCourse();
    const setup = lessonOf(course, "setup");
    const bad = (id: string): Draft<Inline>[] => [link({ kind: "lesson", lessonId: id })];
    blockOf(setup.teach, "note").text = bad("note");
    (blockOf(setup.steps, "steps").steps[0] as Draft<Step>).fix = bad("fix");
    setup.lede = bad("lede");
    const SETUP = "content/stages/01-wake-the-rookery/lessons/setup.md";
    expect(validateLinks(course as Course).map((error) => `${error.file}:${error.line} ${error.detail.split(" ")[2]}`)).toEqual([
      `${SETUP}:0 lesson:lede`,
      `${SETUP}:36 lesson:note`,
      `${SETUP}:65 lesson:fix`,
    ]);
  });
});
