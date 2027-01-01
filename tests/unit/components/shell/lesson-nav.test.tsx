// @vitest-environment jsdom
import "./support/next-links";
import { afterEach, describe, expect, it } from "vitest";
import { LessonNav } from "@/components/shell/lesson-nav";
import { stageClass } from "@/design/stage-class";
import { cleanup, render } from "../../../helpers/render";
import { course, lessons, realStore, setLessonDone, WithCourse } from "./support/real-course";
import { seenText, spokenName, staticDom } from "./support/static-dom";

afterEach(cleanup);

const strip = (current?: string): HTMLElement =>
  staticDom(
    <WithCourse>
      <LessonNav stages={course.stages} current={current} />
    </WithCourse>,
  );

describe("LessonNav, with the real course", () => {
  it("is a nav named Lessons that holds 1 ordered list", () => {
    const page = strip();
    expect([...page.querySelectorAll("nav")].map((nav) => nav.getAttribute("aria-label"))).toEqual(["Lessons"]);
    expect(page.querySelectorAll("nav > ol")).toHaveLength(1);
  });

  it("links all 65 lessons, in course order", () => {
    const links = [...strip().querySelectorAll("nav ol > li > a")];
    expect(links).toHaveLength(65);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(lessons.map((lesson) => `/lessons/${lesson.id}/`));
  });

  it("names each link by its badge and its nav label, and shows the same words", () => {
    const links = [...strip().querySelectorAll("nav a")];
    const expected = lessons.map((lesson) => `${lesson.badge} ${lesson.navLabel}`);
    expect(links.map(spokenName)).toEqual(expected);
    expect(links.map(seenText)).toEqual(expected);
    expect(expected.slice(0, 3)).toEqual(["0 Setup", "1 Model", "2 Loop"]);
    expect(expected).toContain("B0 TS setup");
    expect(expected).toContain("\u2605 Capstone");
  });

  it("gives each item its stage's color class", () => {
    const items = [...strip().querySelectorAll("nav li")];
    expect(items.map((item) => [...item.classList].filter((name) => name.startsWith("stage-")))).toEqual(lessons.map((lesson) => [stageClass(lesson.stageId)]));
    expect(new Set(items.flatMap((item) => [...item.classList].filter((name) => name.startsWith("stage-")))).size).toBe(9);
  });

  it("marks no link as the current page on a stage page", () => {
    expect(strip().querySelectorAll("[aria-current]")).toHaveLength(0);
  });

  it("marks the lesson the reader is on, and only that one", () => {
    const marked = [...strip("w6").querySelectorAll("[aria-current]")];
    expect(marked.map((link) => [link.getAttribute("href"), link.getAttribute("aria-current")])).toEqual([["/lessons/w6/", "page"]]);
  });

  it("shows a check mark and says done on the lessons the reader has finished", () => {
    const store = realStore();
    const page = render(
      <WithCourse store={store}>
        <LessonNav stages={course.stages} current="m2" />
      </WithCourse>,
    );
    expect(page.querySelectorAll("svg.done-mark")).toHaveLength(0);
    setLessonDone(store, "m1", true);
    setLessonDone(store, "capstone", true);
    const done = [...page.querySelectorAll("nav a")].filter((link) => link.querySelector("svg.done-mark"));
    expect(done.map(spokenName)).toEqual(["1 Model, done", "\u2605 Capstone, done"]);
    expect(done.map(seenText)).toEqual(["1 Model", "\u2605 Capstone"]);
    setLessonDone(store, "m1", false);
    expect([...page.querySelectorAll("nav a")].filter((link) => link.querySelector("svg.done-mark")).map(spokenName)).toEqual(["\u2605 Capstone, done"]);
  });

  it("draws only the stages it is given", () => {
    const first = course.stages.slice(0, 1);
    const page = staticDom(
      <WithCourse>
        <LessonNav stages={first} />
      </WithCourse>,
    );
    expect(page.querySelectorAll("nav a")).toHaveLength(9);
  });
});
