// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ExamMapsPage, { metadata } from "@/app/exam-maps/page";
import { ExamSections } from "@/app/_parts/exam-sections";
import type { Block } from "@/content/types";
import { appSources } from "./support/app-sources";
import { course, headingLevels, headingsInOrder, hrefs, pageDom, textOf, texts } from "./support/render-page";

const page = pageDom(<ExamMapsPage />);
const source = course.pages["exam-maps"];

describe("the exam maps page", () => {
  it("is titled with the page file's title, and marks its own link in the header", () => {
    expect(metadata).toEqual({ title: "Where each exam topic is taught" });
    expect(texts(page, "main h1")).toEqual([source.title]);
    expect(texts(page, "header.site-header [aria-current=page]")).toEqual(["Exam map"]);
    expect(page.querySelectorAll("main#main")).toHaveLength(1);
  });

  it("opens with the course's own line, which links the 3 exams on this page", () => {
    const lead = page.querySelector("main h1 + p");
    expect(textOf(lead)).toBe("Three exams, one table each: AWS, Microsoft and Google.");
    expect(hrefs(lead as Element, "a")).toEqual(["/exam-maps/#exam-aws", "/exam-maps/#exam-ms", "/exam-maps/#exam-google"]);
  });

  it("sets each exam in 1 section, in the color of the relay that teaches its cloud", () => {
    const sections = [...page.querySelectorAll("main section.exam")];
    expect(sections.map((section) => [section.querySelector("h2")?.id, section.className])).toEqual([
      ["exam-aws", "exam stage-north-relay"],
      ["exam-ms", "exam stage-east-relay"],
      ["exam-google", "exam stage-west-relay"],
    ]);
    expect(sections.map((section) => section.getAttribute("aria-labelledby"))).toEqual(["exam-aws", "exam-ms", "exam-google"]);
    expect(sections.every((section) => section.firstElementChild?.tagName === "H2")).toBe(true);
  });

  it("keeps the tie between an exam and a color in 1 place, the page file, and names 3 relays the course has", () => {
    const text = readFileSync("src/app/exam-maps/page.tsx", "utf8");
    const pairs = [...text.matchAll(/"(exam-[a-z]+)": "([a-z-]+)"/g)].map((match) => [match[1], match[2]]);
    expect(pairs).toEqual([["exam-aws", "north-relay"], ["exam-ms", "east-relay"], ["exam-google", "west-relay"]]);
    const ids = course.stages.map((stage) => stage.id);
    expect(pairs.every(([, stageId]) => ids.includes(stageId ?? ""))).toBe(true);
    expect(appSources().filter((source) => /-relay"/.test(source.text)).map((source) => source.file)).toEqual(["src/app/exam-maps/page.tsx"]);
  });

  it("keeps every table, its 15 group rows and its 78 lesson links, all inside the 3 sections", () => {
    expect(page.querySelectorAll("main section.exam table")).toHaveLength(page.querySelectorAll("main table").length);
    expect(page.querySelectorAll("main section.exam tr.group")).toHaveLength(15);
    expect(page.querySelectorAll("main section.exam td a[href^='/lessons/']")).toHaveLength(78);
  });

  it("shows every block of the page file, once", () => {
    const shown = page.querySelectorAll("main .wrap > p, main .wrap > section > *").length;
    expect(shown).toBe(source.blocks.length);
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
  });
});

describe("ExamSections", () => {
  const EXAM_STAGES = { "exam-aws": "north-relay" };
  const heading = (anchor: string | null): Block => ({ kind: "heading", line: 3, text: "An exam", anchor });

  it("stops the build for an exam heading with no stage color", () => {
    expect(() => pageDom(<ExamSections blocks={[heading("exam-other")]} stages={EXAM_STAGES} file="content/pages/exam-maps.md" />)).toThrow(
      'content/pages/exam-maps.md:3: the section "exam-other" has no stage color.',
    );
  });

  it("leaves a heading with no anchor inside the section it sits in", () => {
    const made = pageDom(<ExamSections blocks={[heading("exam-aws"), heading(null)]} stages={EXAM_STAGES} file="x.md" />);
    expect(made.querySelectorAll("section")).toHaveLength(1);
    expect(made.querySelectorAll("section h2")).toHaveLength(2);
  });
});
