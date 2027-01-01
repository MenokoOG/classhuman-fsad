// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { LessonBody } from "@/components/content/lesson-body";
import { LessonHeader } from "@/components/content/lesson-header";
import { ReferenceFiles } from "@/components/content/reference-files";
import { StageCard } from "@/components/content/stage-card";
import { toProgressIndex } from "@/content/to-progress-index";
import type { Course } from "@/content/types";
import { smallCourse } from "../../../fixtures/course/small-course";
import { dom, everyBlockLesson, markup, texts } from "./support/render-content";

const lesson = everyBlockLesson();
const course = smallCourse() as Course;
const index = toProgressIndex(course);
const [first, second] = course.stages;
if (!first || !second) throw new Error("the small course has 2 stages");
const setup = first.lessons[0];
const m1 = first.lessons[1];
const t0 = second.lessons[0];
if (!setup || !m1 || !t0) throw new Error("the small course has 3 lessons");

describe("LessonHeader", () => {
  const header = (): HTMLElement => dom(<LessonHeader lesson={setup} />, index);

  it("is a header in the lesson's stage class, with the badge, the tag and the title", () => {
    const host = header();
    expect(host.firstElementChild?.tagName).toBe("HEADER");
    expect(host.firstElementChild?.className).toBe("lesson-head stage-wake-the-rookery");
    expect(host.querySelector(".lesson-badge")?.textContent).toBe("0");
    expect(host.querySelector(".lesson-tag")?.textContent).toBe("Part 1");
    expect(host.querySelector("h1")?.textContent).toBe("Set up");
  });

  it("writes the title as an h1 with no attributes, the only h1 it holds", () => {
    const host = header();
    expect(host.querySelectorAll("h1")).toHaveLength(1);
    expect(host.querySelector("h1")?.attributes).toHaveLength(0);
  });

  it("shows the box count and the lesson's Done box", () => {
    const host = header();
    expect(host.querySelector(".box-count")?.textContent).toBe("0 of 3 boxes ticked");
    expect(host.querySelector("label.lesson-done-box")?.textContent).toBe("Done");
    expect(host.querySelector("label.lesson-done-box input")?.id).toBe("box-setup");
  });

  it("draws a long badge in small type", () => {
    expect(dom(<LessonHeader lesson={m1} />, index).querySelector(".lesson-badge")?.className).toBe("lesson-badge lesson-badge-small");
    expect(header().querySelector(".lesson-badge")?.className).toBe("lesson-badge");
  });
});

describe("LessonBody", () => {
  const body = (): HTMLElement => dom(<LessonBody lesson={lesson} />);

  it("holds 2 columns in the stage's class: teach first, then steps", () => {
    const root = body().firstElementChild;
    expect(root?.className).toBe("lesson-cols stage-wake-the-rookery");
    expect([...(root?.children ?? [])].map((column) => column.className)).toEqual(["teach", "steps"]);
  });

  it("opens the teach column with the lede", () => {
    const lede = body().querySelector(".teach > :first-child");
    expect(lede?.className).toBe("lede");
    expect(lede?.textContent).toBe("Every block kind, with bold, em, code and a link.");
    expect(lede?.querySelector("a")?.getAttribute("href")).toMatch(/^\/lessons\/m1\/?$/);
  });

  it("puts the teach blocks in the first column, and the steps, notes, reveals and criteria in the second", () => {
    const host = body();
    expect(host.querySelectorAll(".teach ol.step-list, .teach .criteria")).toHaveLength(0);
    expect(host.querySelectorAll(".teach dl.facts, .teach table, .teach .weights, .teach blockquote")).toHaveLength(4);
    expect(host.querySelectorAll(".steps ol.step-list")).toHaveLength(1);
    expect(host.querySelectorAll(".steps .criteria input")).toHaveLength(2);
    expect(texts(host, ".steps > h2")).toEqual(["Do"]);
  });

  it("links a file of its own lesson by the anchor alone", () => {
    expect(body().querySelector(".teach > p:nth-child(2) a")?.getAttribute("href")).toBe("#f-z9-1");
  });

  it("holds no h1: the header has the page's only one", () => {
    expect(body().querySelectorAll("h1")).toHaveLength(0);
  });
});

describe("ReferenceFiles", () => {
  it("shows every file whole, under the course's heading, each under its file id", () => {
    const host = dom(<ReferenceFiles lesson={lesson} />);
    const section = host.querySelector("section");
    expect(section?.className).toBe("reference-files stage-wake-the-rookery");
    expect(section?.querySelector("h2")?.textContent).toBe("Reference code: read it whole, then type it");
    expect(section?.getAttribute("aria-labelledby")).toBe(section?.querySelector("h2")?.id);
    expect([...host.querySelectorAll("figure.code-box")].map((file) => file.id)).toEqual(["f-z9-1", "f-z9-2", "f-z9-3"]);
  });

  it("captions a file with its label when it has one, else with its path", () => {
    expect(texts(dom(<ReferenceFiles lesson={lesson} />), "figcaption code")).toEqual(["server/app.py", "README.md (add at the end)", "rookery-ts/src/a.ts"]);
  });

  it("keeps the code as written: a final newline, backticks and a character outside ASCII", () => {
    const codes = texts(dom(<ReferenceFiles lesson={lesson} />), "pre code");
    expect(codes).toEqual(lesson.files.map((file) => file.code));
    expect(codes[0]?.endsWith(")\n")).toBe(true);
    expect(codes[1]).toBe("```bash\necho `date`\n```");
    expect(codes[2]).toContain("a \u2013 b");
    expect(texts(dom(<ReferenceFiles lesson={lesson} />), ".line-count")).toEqual(["1 line", "3 lines", "1 line"]);
  });

  it("is nothing at all for a lesson with no files", () => {
    expect(markup(<ReferenceFiles lesson={{ ...lesson, files: [] }} />)).toBe("");
  });
});

describe("StageCard", () => {
  const card = (): HTMLElement => dom(<StageCard stage={first} />, index);

  it("is an article in the stage's class, with the title, subject and label", () => {
    const host = card();
    expect(host.firstElementChild?.tagName).toBe("ARTICLE");
    expect(host.firstElementChild?.className).toBe("stage-card stage-wake-the-rookery");
    expect(host.querySelector(".stage-head h3")?.textContent).toBe("Stage 1");
    expect(host.querySelector(".stage-subject")?.textContent).toBe("A subject");
    expect(host.querySelector(".stage-label")?.textContent).toBe("Required");
  });

  it("links the title to the stage page", () => {
    expect(card().querySelector(".stage-head h3 a")?.getAttribute("href")).toMatch(/^\/stages\/wake-the-rookery\/?$/);
  });

  it("shows the blurb, what you can do after it and what to show, in the course's words", () => {
    expect(texts(card(), ".stage-body > p").slice(0, 3)).toEqual(["What this stage is.", "After this you can: Run the project.", "Show your lead: Show the first lesson."]);
    expect(texts(card(), ".stage-body strong")).toEqual(["After this you can:", "Show your lead:"]);
  });

  it("links the start text to the stage's first lesson, beside the stage's count", () => {
    const start = card().querySelector("a.stage-start");
    expect(start?.textContent).toBe("Start here");
    expect(start?.getAttribute("href")).toMatch(/^\/lessons\/setup\/?$/);
    expect(card().querySelector(".stage-count")?.textContent).toBe("0 of 2 done");
    expect(dom(<StageCard stage={second} />, index).querySelector("a.stage-start")?.getAttribute("href")).toMatch(/^\/lessons\/t0\/?$/);
  });

  it("shows no start link for a stage with no lessons", () => {
    const host = dom(<StageCard stage={{ ...first, lessons: [] }} />, index);
    expect(host.querySelector("a.stage-start")).toBeNull();
    expect(host.querySelector(".stage-count")?.textContent).toBe("0 of 2 done");
  });
});
