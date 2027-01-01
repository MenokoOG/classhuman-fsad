import { describe, expect, it } from "vitest";
import { assembleCourse } from "@/content/assemble-course";
import { smallSources } from "../../fixtures/course/small-course";
import { smallCourseFiles } from "../../fixtures/course/small-course-files";

const STAGE_1 = "content/stages/01-wake-the-rookery/";
const STAGE_2 = "content/stages/02-raise-the-second-nest/";

/** The small course with some files changed by `edit`. */
function assembled(edit: (files: Record<string, string>) => void) {
  const files = smallCourseFiles();
  edit(files);
  return assembleCourse(smallSources(files));
}

const change = (file: string, from: string, to: string) => (files: Record<string, string>) => {
  files[file] = (files[file] as string).replace(from, to);
};

describe("assembleCourse", () => {
  it("builds the whole course from its files", () => {
    const { course, errors } = assembleCourse(smallSources());
    expect(errors).toEqual([]);
    expect(course).toMatchObject({ file: "content/course.md", id: "fsad", version: "1.0.0", mapRows: [{ title: "Python core" }, { title: "TypeScript" }] });
    expect(course?.stages.map((stage) => [stage.id, stage.file, stage.lessons.map((lesson) => lesson.id)])).toEqual([
      ["wake-the-rookery", `${STAGE_1}stage.md`, ["setup", "m1"]],
      ["raise-the-second-nest", `${STAGE_2}stage.md`, ["t0"]],
    ]);
    expect(course?.home).toMatchObject({ file: "content/pages/home.md", title: "Small course" });
    expect(course?.finder.situations).toHaveLength(1);
    expect(Object.keys(course?.pages ?? {}).sort()).toEqual(["about", "exam-maps", "laws", "setup", "tested"]);
    expect(course?.pages.setup.title).toBeNull();
  });

  it("gives each lesson its stage's id and repo", () => {
    const { course } = assembleCourse(smallSources());
    const t0 = course?.stages[1]?.lessons[0];
    expect(t0).toMatchObject({ stageId: "raise-the-second-nest", file: `${STAGE_2}lessons/t0.md` });
    expect(t0?.files[0]?.repo).toBe("rookery-ts");
  });

  it("sorts stages and lessons by order, whatever order the files come in", () => {
    const { course } = assembleCourse(smallSources().reverse());
    expect(course?.stages.map((stage) => stage.order)).toEqual([1, 2]);
    expect(course?.stages[0]?.lessons.map((lesson) => lesson.id)).toEqual(["setup", "m1"]);
  });

  it("keeps 1 error per broken file and goes on to the next file", () => {
    const { course, errors } = assembled((files) => {
      change("content/course.md", "kind: course", "kind: curse")(files);
      change(`${STAGE_1}lessons/setup.md`, "> A quote.", "> A *quote.")(files);
      change(`${STAGE_1}lessons/setup.md`, "- one", "- [one")(files);
      change(`${STAGE_1}lessons/m1.md`, "lede: Build", "lede: *Build")(files);
      change("content/pages/about.md", "Copyright.", "Copy]right.")(files);
      change("content/pages/home.md", "brand: A brand\n", "")(files);
      change("content/pages/finder.md", "Situation: ", "Situation; ")(files);
    });
    expect(course).toBeNull();
    expect(errors.map((error) => `${error.file}:${error.line}`)).toEqual([
      "content/course.md:2",
      "content/pages/about.md:7",
      "content/pages/finder.md:10",
      "content/pages/home.md:0",
      `${STAGE_1}lessons/m1.md:12`,
      `${STAGE_1}lessons/setup.md:47`,
    ]);
  });

  it("still parses a broken stage's lessons when the stage.md names its repo", () => {
    const { errors } = assembled((files) => {
      change(`${STAGE_2}stage.md`, "## Blurb", "## Blurp")(files);
      change(`${STAGE_2}lessons/t0.md`, "A paragraph.", "A `paragraph.")(files);
    });
    expect(errors.map((error) => `${error.file}:${error.line}`)).toEqual([`${STAGE_2}lessons/t0.md:14`, `${STAGE_2}stage.md:12`]);
  });

  it("still parses a broken stage's lessons when the stage.md names no repo, so 1 run names every broken file", () => {
    const { errors } = assembled((files) => {
      change(`${STAGE_2}stage.md`, "repo: rookery-ts", "repo: other")(files);
      change(`${STAGE_2}lessons/t0.md`, "A paragraph.", "A `paragraph.")(files);
    });
    expect(errors.map((error) => `${error.file}:${error.line}: ${error.field}`)).toEqual([`${STAGE_2}lessons/t0.md:14: paragraph`, `${STAGE_2}stage.md:8: repo`]);
  });

  it.each(["rookery", "rookery-ts"])("reports no fault a lesson only has under the wrong repo, when the stage.md names none: a file with repo=%j", (repo) => {
    const { errors } = assembled((files) => {
      change(`${STAGE_2}stage.md`, "repo: rookery-ts", "repo: other")(files);
      change(`${STAGE_2}lessons/t0.md`, 'path="package.json" lang="json"', `path="${repo}/package.json" lang="json" repo="${repo}"`)(files);
    });
    expect(errors.map((error) => `${error.file}:${error.line}: ${error.field}`)).toEqual([`${STAGE_2}stage.md:8: repo`]);
  });

  it("still reports a repo that repeats the stage's, when a broken stage.md names its repo", () => {
    const { errors } = assembled((files) => {
      change(`${STAGE_2}stage.md`, "## Blurb", "## Blurp")(files);
      change(`${STAGE_2}lessons/t0.md`, 'path="package.json" lang="json"', 'path="rookery-ts/package.json" lang="json" repo="rookery-ts"')(files);
    });
    expect(errors.map((error) => `${error.file}:${error.line}: ${error.field}`)).toEqual([`${STAGE_2}lessons/t0.md:30: file`, `${STAGE_2}stage.md:12: section`]);
  });

  it("reports a file the course needs and the listing doesn't have", () => {
    const sources = smallSources().filter((source) => !["content/course.md", "content/pages/laws.md"].includes(source.file));
    const { course, errors } = assembleCourse(sources);
    expect(course).toBeNull();
    expect(errors.map((error) => error.message)).toEqual(["content/course.md: file: this file is missing", "content/pages/laws.md: file: this file is missing"]);
  });

  it("lets an error that isn't a content fault through", () => {
    const broken = smallSources().map((source) => (source.file === "content/course.md" ? { ...source, lines: null as unknown as string[] } : source));
    expect(() => assembleCourse(broken)).toThrow(TypeError);
  });
});
