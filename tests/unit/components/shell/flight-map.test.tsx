// @vitest-environment jsdom
import "./support/next-links";
import { afterEach, describe, expect, it } from "vitest";
import { FlightMap } from "@/components/shell/flight-map";
import { flightMap } from "@/content/flight-map";
import { stageClass } from "@/design/stage-class";
import { cleanup, render } from "../../../helpers/render";
import { course, lessons, realStore, setLessonDone, WithCourse } from "./support/real-course";
import { seenText, spokenName, staticDom, textOf } from "./support/static-dom";

afterEach(cleanup);

const rows = flightMap(course);
const label = course.home.mapLabel;
const map = (): HTMLElement =>
  staticDom(
    <WithCourse>
      <FlightMap rows={rows} label={label} />
    </WithCourse>,
  );

describe("FlightMap, with the real course", () => {
  it("is a nav named by the home page's map label", () => {
    const page = map();
    expect([...page.querySelectorAll("nav")].map((nav) => nav.getAttribute("aria-label"))).toEqual(["Course map: sixty-five lessons on seven rows, filled when done"]);
  });

  it("is real lists and links: no image role, no made-up link role and no tabindex", () => {
    const page = map();
    expect(page.querySelectorAll("[role]")).toHaveLength(0);
    expect(page.querySelectorAll("[tabindex]")).toHaveLength(0);
    expect(page.querySelectorAll("nav > section > ol > li > a[href]")).toHaveLength(65);
  });

  it("draws 1 section per row of the map, each with its title as a heading and 1 ordered list", () => {
    const sections = [...map().querySelectorAll("nav > section")];
    expect(sections.map((section) => textOf(section.querySelector("h3")))).toEqual(course.mapRows.map((row) => row.title));
    expect(sections).toHaveLength(7);
    expect(sections.map((section) => section.querySelectorAll("ol").length)).toEqual(Array(7).fill(1));
    expect(sections.map((section) => section.querySelectorAll("li").length)).toEqual([9, 8, 7, 13, 11, 8, 9]);
  });

  it("links every lesson once, in course order", () => {
    const links = [...map().querySelectorAll("nav a")];
    expect(links.map((link) => link.getAttribute("href"))).toEqual(lessons.map((lesson) => `/lessons/${lesson.id}/`));
  });

  it("names each stop \"Lesson\", its badge and its short label, and shows the badge and the label", () => {
    const links = [...map().querySelectorAll("nav a")];
    expect(links.map(spokenName)).toEqual(lessons.map((lesson) => `Lesson ${lesson.badge}, ${lesson.short}`));
    expect(links.map(seenText)).toEqual(lessons.map((lesson) => `${lesson.badge} ${lesson.short}`));
    expect(spokenName(links[0] as Element)).toBe("Lesson 0, Setup");
    expect(spokenName(links[9] as Element)).toBe("Lesson L1, Fit");
  });

  it("gives each stop its stage's color class, so a row with 2 stages shows 2 colors", () => {
    const stops = [...map().querySelectorAll("nav li")];
    const stageOf = (stop: Element): string[] => [...stop.classList].filter((name) => name.startsWith("stage-"));
    expect(stops.map(stageOf)).toEqual(lessons.map((lesson) => [stageClass(lesson.stageId)]));
    const second = [...map().querySelectorAll("nav > section")][1] as Element;
    expect([...new Set([...second.querySelectorAll("li")].flatMap(stageOf))]).toEqual([stageClass("live-without-earth"), stageClass("dig-the-vault")]);
  });

  it("sets the longer badges smaller", () => {
    const small = [...map().querySelectorAll(".map-badge-small")].map((badge) => badge.textContent);
    expect(small).toEqual(lessons.filter((lesson) => lesson.badgeSmall).map((lesson) => lesson.badge));
    expect(small).toHaveLength(4);
  });

  it("fills a stop in when its lesson is done: a check mark, and \", done\" in its name", () => {
    const store = realStore();
    const page = render(
      <WithCourse store={store}>
        <FlightMap rows={rows} label={label} />
      </WithCourse>,
    );
    const done = (): string[] => [...page.querySelectorAll("nav a")].filter((link) => link.querySelector("svg.done-mark")).map(spokenName);
    expect(done()).toEqual([]);
    setLessonDone(store, "setup", true);
    setLessonDone(store, "g8", true);
    expect(done()).toEqual(["Lesson 0, Setup, done", "Lesson G8, Deploy, done"]);
    expect(page.querySelectorAll("svg.done-mark")).toHaveLength(2);
    setLessonDone(store, "setup", false);
    expect(done()).toEqual(["Lesson G8, Deploy, done"]);
  });

  it("puts the name and the mark ahead of the badge, so the stylesheet can fill the badge that follows a mark", () => {
    const store = realStore();
    const page = render(
      <WithCourse store={store}>
        <FlightMap rows={rows} label={label} />
      </WithCourse>,
    );
    setLessonDone(store, "m1", true);
    const link = page.querySelector('a[href="/lessons/m1/"]');
    expect([...(link?.children ?? [])].map((child) => child.getAttribute("class"))).toEqual(["visually-hidden", "done-mark", "map-badge", "map-label"]);
  });

  it("draws the rows it is given, and nothing for no rows", () => {
    const page = staticDom(
      <WithCourse>
        <FlightMap rows={[]} label="Empty map" />
      </WithCourse>,
    );
    expect(page.querySelector("nav")?.getAttribute("aria-label")).toBe("Empty map");
    expect(page.querySelectorAll("section")).toHaveLength(0);
  });
});
