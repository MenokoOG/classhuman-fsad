import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { courseCounts } from "@/content/course-counts";
import { flightMap } from "@/content/flight-map";
import { lessonNeighbors } from "@/content/lesson-neighbors";
import { loadCourse } from "@/content/load-course";
import { statedCounts } from "@/content/stated-counts";
import { toProgressIndex } from "@/content/to-progress-index";
import { courseLessons } from "@/content/walk-course";
import { stageClass } from "@/design/stage-class";
import { classNames, readSheet } from "../unit/design/support/read-css";

const course = loadCourse();
const lessons = courseLessons(course);

describe("the real course", () => {
  it("loads, and holds 9 stages, 65 lessons, 296 steps, 58 break-it steps, 187 criteria, 97 reveals, 247 files and 37 not-tested rows", () => {
    expect(courseCounts(course)).toEqual({ stages: 9, lessons: 65, steps: 296, breakSteps: 58, criteria: 187, reveals: 97, files: 247, notTested: 37 });
    expect(course.expected).toEqual(courseCounts(course));
  });

  it("has the version package.json has", () => {
    const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
    expect(course.version).toBe(version);
    expect(course.id).toBe("fsad");
    expect(course.title).toBe("classHuman AI FSAD");
  });

  it("spreads its lessons over the stages as 9, 6, 2, 7, 12, 1, 11, 8 and 9", () => {
    expect(course.stages.map((stage) => stage.lessons.length)).toEqual([9, 6, 2, 7, 12, 1, 11, 8, 9]);
    expect(course.stages.map((stage) => stage.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(course.stages.filter((stage) => stage.repo === "rookery-ts").map((stage) => stage.id)).toEqual(["raise-the-second-nest"]);
  });

  it("states 65 test counts: 27 for the whole Python suite, 31 for 1 Python test file and 7 for the TypeScript suite", () => {
    const counts = statedCounts(course);
    const of = (kind: string): number => counts.filter((count) => count.kind === kind).length;
    expect(counts).toHaveLength(65);
    expect([of("python-suite"), of("python-file"), of("typescript-suite")]).toEqual([27, 31, 7]);
    expect(counts.every((count) => count.passed > 0)).toBe(true);
  });

  it("gives every stage a color class in stages.css, and the sheet holds no other class", () => {
    const classes = classNames(readSheet("stages.css"));
    expect([...classes].sort()).toEqual(course.stages.map((stage) => stageClass(stage.id)).sort());
  });

  it("has the description the web app manifest carries", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as { description?: unknown; name?: unknown };
    expect(manifest.description).toBe(course.description);
    expect(manifest.name).toBe(course.title);
  });

  it("gives the progress units 548 boxes with unique ids: 65 lessons, 296 steps and 187 criteria", () => {
    const index = toProgressIndex(course);
    const ids = index.lessons.flatMap((lesson) => [lesson.id, ...lesson.stepIds, ...lesson.criterionIds]);
    expect(ids).toHaveLength(548);
    expect(new Set(ids).size).toBe(548);
    expect(ids.every((id) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))).toBe(true);
    expect(index.lessons.filter((lesson) => lesson.criterionIds.length === 0).map((lesson) => lesson.id)).toEqual(["setup", "t0"]);
  });

  it("draws every lesson once on a flight map of 7 rows", () => {
    const rows = flightMap(course);
    expect(rows).toHaveLength(7);
    expect(rows.flatMap((row) => row.stops.map((stop) => stop.lessonId))).toEqual(lessons.map((lesson) => lesson.id));
  });

  it("chains the lessons from setup to g8, across stage borders", () => {
    expect(lessonNeighbors(course, "setup")).toMatchObject({ previous: null, next: { id: "m1" } });
    expect(lessonNeighbors(course, "a8")).toMatchObject({ previous: { id: "m7" }, next: { id: "l1" } });
    expect(lessonNeighbors(course, "g8")).toMatchObject({ previous: { id: "g7" }, next: null });
  });

  it("names every lesson in the finder but the capstone, and points every finder hit at a lesson", () => {
    const ids = new Set(lessons.map((lesson) => lesson.id));
    expect(lessons.filter((lesson) => lesson.finderLabel === null).map((lesson) => lesson.id)).toEqual(["capstone"]);
    expect(course.finder.situations).toHaveLength(36);
    const hits = course.finder.situations.flatMap((situation) => situation.hits);
    expect(hits).toHaveLength(53);
    expect(hits.filter((hit) => !ids.has(hit.lessonId))).toEqual([]);
  });
});
