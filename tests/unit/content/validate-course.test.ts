import { describe, expect, it } from "vitest";
import type { ContentError } from "@/content/content-errors";
import type { Course } from "@/content/types";
import { validateCourse } from "@/content/validate-course";
import { APP_VERSION, blockOf, lessonOf, smallCourse } from "../../fixtures/course/small-course";
import type { Draft } from "../../fixtures/course/small-course";

const STAGE_1 = "content/stages/01-wake-the-rookery/";
const STAGE_2 = "content/stages/02-raise-the-second-nest/";
const SETUP = `${STAGE_1}lessons/setup.md`;
const M1 = `${STAGE_1}lessons/m1.md`;
const T0 = `${STAGE_2}lessons/t0.md`;

/** The small course with 1 thing broken by `edit`, through `validateCourse`. */
function faults(edit: (course: Draft<Course>) => void, appVersion: string = APP_VERSION): ContentError[] {
  const course = smallCourse();
  edit(course);
  return validateCourse(course as Course, { appVersion });
}
const messages = (edit: (course: Draft<Course>) => void): string[] => faults(edit).map((error) => error.message);
const stepsOf = (course: Draft<Course>, id: string) => blockOf(lessonOf(course, id).steps, "steps").steps;
const firstStep = (course: Draft<Course>, id: string) => stepsOf(course, id)[0] as ReturnType<typeof stepsOf>[number];
const firstFile = (course: Draft<Course>, id: string) => lessonOf(course, id).files[0] as Draft<Course>["stages"][number]["lessons"][number]["files"][number];
const secondStage = (course: Draft<Course>) => course.stages[1] as Draft<Course>["stages"][number];

describe("validateCourse", () => {
  it("passes the small course", () => {
    expect(validateCourse(smallCourse() as Course, { appVersion: APP_VERSION })).toEqual([]);
  });

  it("V2: stage orders run 1 to n", () => {
    expect(messages((course) => {
      secondStage(course).order = 3;
      secondStage(course).file = "content/stages/03-raise-the-second-nest/stage.md";
    })).toEqual(["content/stages/03-raise-the-second-nest/stage.md: V2: stage order values run 1 to 2 with no gap or repeat; this one is 3"]);
  });

  it("V2: lesson orders run 1 to n inside a stage", () => {
    expect(messages((course) => { lessonOf(course, "m1").order = 1; })).toEqual([`${M1}: V2: lesson order values run 1 to 2 with no gap or repeat; this one is 1`]);
  });

  it("V2: a stage folder is named NN-<id>", () => {
    expect(messages((course) => { secondStage(course).file = "content/stages/03-raise-the-second-nest/stage.md"; }))
      .toEqual(['content/stages/03-raise-the-second-nest/stage.md: V2: the folder of stage "raise-the-second-nest" with order 2 is named "02-raise-the-second-nest", not "03-raise-the-second-nest"']);
  });

  it("V2: a stage file with no folder in its path is a fault, not a crash", () => {
    expect(messages((course) => { secondStage(course).file = "stage.md"; })).toEqual(['stage.md: V2: the folder of stage "raise-the-second-nest" with order 2 is named "02-raise-the-second-nest", not ""']);
  });

  it("V2: a lesson file is named <id>.md", () => {
    expect(messages((course) => { lessonOf(course, "t0").file = `${STAGE_2}lessons/b0.md`; })).toEqual([`${STAGE_2}lessons/b0.md: V2: the file of lesson "t0" is named "t0.md", not "b0.md"`]);
  });

  it("V3: stage ids are unique", () => {
    expect(messages((course) => {
      secondStage(course).id = "wake-the-rookery";
      secondStage(course).file = "content/stages/02-wake-the-rookery/stage.md";
      course.mapRows = [{ title: "All", stageIds: ["wake-the-rookery"] }];
    })).toEqual(['content/stages/02-wake-the-rookery/stage.md: V3: the stage id "wake-the-rookery" is used twice']);
  });

  it("V3: lesson ids and file ids are unique across the course", () => {
    expect(messages((course) => {
      const lesson = lessonOf(course, "t0");
      lesson.id = "m1";
      lesson.file = `${STAGE_2}lessons/m1.md`;
      lesson.finderLabel = "The other m1";
      (lesson.files[0] as ReturnType<typeof firstFile>).id = "f-m1-1";
      for (const item of blockOf(lesson.steps, "steps").steps.flatMap((step) => step.items)) if (item.kind === "file-ref") item.fileId = "f-m1-1";
    })).toEqual([
      `${STAGE_2}lessons/m1.md: V3: the lesson id "m1" is used twice`,
      `${STAGE_2}lessons/m1.md:30: V3: the file id "f-m1-1" is used twice`,
    ]);
  });

  it("V4: a file id is f-<lesson id>-<N>, by position", () => {
    expect(messages((course) => {
      (lessonOf(course, "setup").files[1] as ReturnType<typeof firstFile>).id = "f-setup-3";
      for (const item of firstStep(course, "setup").items) if (item.kind === "file-ref" && item.fileId === "f-setup-2") item.fileId = "f-setup-3";
    })).toEqual([`${SETUP}:100: V4: file 2 of lesson "setup" has the id "f-setup-2", not "f-setup-3"`]);
  });

  it("V5: a lesson has exactly 1 steps block", () => {
    expect(messages((course) => {
      const lesson = lessonOf(course, "t0");
      lesson.steps = lesson.steps.filter((block) => block.kind !== "steps");
      lesson.files = [];
      course.expected.steps = 4;
      course.expected.files = 3;
    })).toEqual([`${T0}: V5: a lesson has exactly 1 :::steps block; this one has 0`]);
    expect(messages((course) => {
      const lesson = lessonOf(course, "m1");
      lesson.steps.push({ ...blockOf(lesson.steps, "steps"), line: 40, steps: [{ ...firstStep(course, "m1"), items: firstStep(course, "m1").items.filter((item) => item.kind === "check") }] });
      course.expected.steps = 6;
    })).toEqual([`${M1}:40: V5: a lesson has exactly 1 :::steps block; this one has 2`]);
  });

  it("V5: the steps block has 1 or more steps, and a lesson has at most 1 criteria block", () => {
    expect(messages((course) => {
      blockOf(lessonOf(course, "t0").steps, "steps").steps = [];
      lessonOf(course, "t0").files = [];
      course.expected.steps = 4;
      course.expected.files = 3;
    })).toEqual([`${T0}:18: V5: the :::steps block has no step`]);
    expect(messages((course) => {
      const lesson = lessonOf(course, "setup");
      lesson.steps.push({ ...blockOf(lesson.steps, "criteria"), line: 88 });
      course.expected.criteria = 3;
    })).toEqual([`${SETUP}:88: V5: a lesson has at most 1 :::criteria block; this one has 2`]);
  });

  it("V6: a step has a title, exactly 1 Check and a Fix", () => {
    expect(messages((course) => { firstStep(course, "t0").title = ""; })).toEqual([`${T0}:19: V6: the step has no title`]);
    expect(messages((course) => {
      const step = firstStep(course, "t0");
      step.items = step.items.filter((item) => item.kind !== "check");
    })).toEqual([`${T0}:19: V6: a step has exactly 1 "Check: " line; this one has 0`]);
    expect(messages((course) => {
      const step = firstStep(course, "t0");
      step.items.push({ kind: "check", text: [{ kind: "text", text: "Again." }], line: 24 });
    })).toEqual([`${T0}:19: V6: a step has exactly 1 "Check: " line; this one has 2`]);
    expect(messages((course) => { firstStep(course, "t0").fix = []; })).toEqual([`${T0}:19: V6: the step has no "Fix: " text`]);
  });

  it("V7: only a Break step is titled Break it on purpose", () => {
    expect(messages((course) => { (stepsOf(course, "setup")[1] as ReturnType<typeof firstStep>).title = "Break it"; }))
      .toEqual([`${SETUP}:79: V7: a "Break: " step's title is "Break it on purpose"`]);
    expect(messages((course) => { firstStep(course, "t0").title = "Break it on purpose"; })).toEqual([`${T0}:19: V7: a step titled "Break it on purpose" is written "Break: "`]);
  });

  it("V8: a File line names a file fence in the same lesson", () => {
    expect(messages((course) => { firstStep(course, "t0").items.push({ kind: "file-ref", fileId: "f-setup-1", line: 22 }); }))
      .toEqual([`${T0}:22: V8: "File: f-setup-1" names no file fence in this lesson`]);
  });

  it("V9: a file fence is named by exactly 1 File line", () => {
    expect(messages((course) => { firstStep(course, "t0").items.push({ kind: "file-ref", fileId: "f-t0-1", line: 22 }); }))
      .toEqual([`${T0}:30: V9: file "f-t0-1" is named by 2 "File: " lines in its lesson; it needs exactly 1`]);
    expect(messages((course) => {
      const step = firstStep(course, "t0");
      step.items = step.items.filter((item) => item.kind !== "file-ref");
    })).toEqual([`${T0}:30: V9: file "f-t0-1" is named by 0 "File: " lines in its lesson; it needs exactly 1`]);
  });

  it("V14: a cmd fence's lang is bash or python, in a step and in a note", () => {
    expect(messages((course) => {
      for (const item of firstStep(course, "setup").items) if (item.kind === "command") (item as { lang: string }).lang = "ruby";
      (blockOf(lessonOf(course, "setup").teach, "note").command as { lang: string }).lang = "sh";
    })).toEqual([`${SETUP}:39: V14: a cmd fence's lang is bash or python, not "sh"`, `${SETUP}:67: V14: a cmd fence's lang is bash or python, not "ruby"`]);
  });

  it("V15: a file's lang is a known one and fits its path", () => {
    expect(messages((course) => { firstFile(course, "t0").lang = "python"; })).toEqual([`${T0}:30: V15: the path "package.json" takes lang="json", not "python"`]);
    expect(messages((course) => { (firstFile(course, "t0") as { lang: string }).lang = "jsonc"; })).toEqual([`${T0}:30: V15: the path "package.json" takes lang="json", not "jsonc"`]);
  });

  it.each([
    ["/package.json", "json"],
    ["~/package.json", "json"],
    ["src/../package.json", "json"],
    ["src\\package.json", "json"],
    ["src//package.json", "json"],
    ["", "text"],
  ] as const)("V16: rejects the path %j", (path, lang) => {
    expect(messages((course) => {
      firstFile(course, "t0").path = path;
      firstFile(course, "t0").lang = lang;
    })).toEqual([`${T0}:30: V16: the path "${path}" isn't a plain relative path: no leading / or ~, no .. part, no backslash, no empty part`]);
  });

  it("V17: a file in the other repo has a path that starts with that repo", () => {
    expect(messages((course) => { (lessonOf(course, "setup").files[1] as ReturnType<typeof firstFile>).path = "src/index.ts"; }))
      .toEqual([`${SETUP}:100: V17: this file is in the other repo, so its path starts with "rookery-ts/"`]);
    expect(messages((course) => { (firstFile(course, "t0") as { repo: string }).repo = "nest"; })).toEqual([`${T0}:30: V17: repo is "rookery" or "rookery-ts", not "nest"`]);
  });

  it("V18: an append file's path was written earlier, in the same repo", () => {
    expect(messages((course) => { firstFile(course, "m1").path = "setup.toml"; })).toEqual([`${M1}:43: V18: an append file adds to a file an earlier lesson wrote, and nothing wrote "setup.toml" in rookery`]);
    expect(messages((course) => {
      Object.assign(firstFile(course, "t0"), { path: "pyproject.toml", lang: "toml", append: true });
    })).toEqual([`${T0}:30: V18: an append file adds to a file an earlier lesson wrote, and nothing wrote "pyproject.toml" in rookery-ts`]);
  });

  it("V18: a file written from the other repo's lesson counts", () => {
    expect(messages((course) => { Object.assign(firstFile(course, "t0"), { path: "src/index.ts", lang: "typescript", append: true }); })).toEqual([]);
  });

  it("V19: a table has a body row, and every row has the header's columns", () => {
    const table = (course: Draft<Course>) => blockOf(lessonOf(course, "setup").teach, "table");
    expect(messages((course) => { table(course).rows = table(course).rows.filter((row) => row.kind === "group"); })).toEqual([`${SETUP}:31: V19: the table has no body row`]);
    expect(messages((course) => { table(course).rows.push({ kind: "row", cells: [[{ kind: "text", text: "B" }]] }); })).toEqual([`${SETUP}:35: V19: this row has 1 cell and the header has 2`]);
    expect(messages((course) => { table(course).rows.unshift({ kind: "row", cells: [[], [], []] }); })).toEqual([`${SETUP}:33: V19: this row has 3 cells and the header has 2`]);
  });

  it("V20: a note has a known variant and a title", () => {
    const note = (course: Draft<Course>) => blockOf(lessonOf(course, "setup").teach, "note");
    expect(messages((course) => { (note(course) as { variant: string }).variant = "loud"; })).toEqual([`${SETUP}:36: V20: a note is plain, warn or pause, not "loud"`]);
    expect(messages((course) => { note(course).title = ""; })).toEqual([`${SETUP}:36: V20: the note has no title`]);
  });

  it("V21: facts, criteria, docs and weights blocks have 1 or more rows", () => {
    expect(messages((course) => {
      const lesson = lessonOf(course, "setup");
      blockOf(lesson.teach, "facts").rows = [];
      blockOf(lesson.teach, "docs").items = [];
      blockOf(lesson.teach, "weights").rows = [];
      blockOf(lesson.steps, "criteria").items = [];
      course.expected.notTested = 0;
      course.expected.criteria = 1;
    })).toEqual([`${SETUP}:21: V21: a docs block has 1 or more rows`, `${SETUP}:25: V21: a facts block has 1 or more rows`, `${SETUP}:52: V21: a weights block has 1 or more rows`, `${SETUP}:89: V21: a criteria block has 1 or more rows`]);
  });

  it("V21: the finder and the map have rows", () => {
    expect(messages((course) => { course.finder.situations = []; })).toEqual(["content/pages/finder.md: V21: the finder has no situation"]);
    expect(messages((course) => { (course.finder.situations[0] as Draft<Course>["finder"]["situations"][number]).hits = []; }))
      .toEqual(['content/pages/finder.md:10: V21: the situation "I am new" has no hit']);
    expect(messages((course) => { course.mapRows.push({ title: "Empty", stageIds: [] }); })).toEqual(['content/course.md: V21: the map row "Empty" has no stage']);
    expect(messages((course) => { (course.mapRows[1] as Draft<Course>["mapRows"][number]).stageIds = []; })).toEqual([
      'content/course.md: V23: the map lists the stage "raise-the-second-nest" 0 times; it belongs in exactly 1 row',
      'content/course.md:19: V21: the map row "TypeScript" has no stage',
    ]);
    expect(faults((course) => { course.mapRows = []; }).map((error) => error.field)).toEqual(["V21", "V23", "V23"]);
  });

  it.each([101, -1, 1.5])("V22: rejects the weights bar %d", (bar) => {
    expect(messages((course) => { (blockOf(lessonOf(course, "setup").teach, "weights").rows[0] as { bar: number }).bar = bar; }))
      .toEqual([`${SETUP}:53: V22: a bar is a whole number from 0 to 100, not ${bar}`]);
  });

  it("V23: the map lists every stage exactly once", () => {
    const row = (course: Draft<Course>, index: number) => course.mapRows[index] as Draft<Course>["mapRows"][number];
    expect(messages((course) => { row(course, 1).stageIds.push("wake-the-rookery"); })).toEqual(['content/course.md:19: V23: the map lists the stage "wake-the-rookery" 2 times; it belongs in exactly 1 row']);
    expect(messages((course) => { course.mapRows.pop(); })).toEqual(['content/course.md: V23: the map lists the stage "raise-the-second-nest" 0 times; it belongs in exactly 1 row']);
    expect(messages((course) => { row(course, 0).stageIds.push("moon-base"); })).toEqual(['content/course.md:18: V23: the map names "moon-base", which isn\'t a stage']);
  });

  it("V24: a finder hit names a lesson that has a finderLabel", () => {
    const hit = (course: Draft<Course>) => (course.finder.situations[0] as Draft<Course>["finder"]["situations"][number]).hits[0] as { lessonId: string };
    expect(messages((course) => { hit(course).lessonId = "zz"; })).toEqual(['content/pages/finder.md:11: V24: the hit "zz" names no lesson']);
    expect(messages((course) => { hit(course).lessonId = "t0"; })).toEqual(['content/pages/finder.md:11: V24: the hit "t0" names a lesson with no finderLabel']);
  });

  it("V25: heading anchors are slugs and unique on their page", () => {
    const blocks = (course: Draft<Course>) => course.pages["exam-maps"].blocks;
    expect(messages((course) => { blocks(course).push({ kind: "heading", text: "Two", anchor: "Exam_Two", line: 20 }); }))
      .toEqual(['content/pages/exam-maps.md:20: V25: the anchor "Exam_Two" isn\'t a lowercase slug']);
    expect(messages((course) => { blocks(course).push({ kind: "heading", text: "Two", anchor: "exam-aws", line: 20 }); }))
      .toEqual(['content/pages/exam-maps.md:20: V25: the anchor "exam-aws" is used twice on this page']);
  });

  it.each(["stages", "lessons", "steps", "breakSteps", "criteria", "reveals", "files", "notTested"] as const)("V28: the %s count in course.md equals the content", (key) => {
    const errors = faults((course) => { course.expected[key] += 1; });
    expect(errors.map((error) => error.field)).toEqual(["V28"]);
    expect(errors[0]?.message).toMatch(new RegExp(`^content/course\\.md: V28: the header says ${key}: \\d+, and the content has \\d+$`));
  });

  it("V30: the course version equals the package.json version", () => {
    expect(faults(() => undefined, "1.0.1").map((error) => error.message)).toEqual(['content/course.md: V30: the course version is 1.0.0, and package.json says 1.0.1']);
  });

  it("calls validateLinks", () => {
    expect(faults((course) => { lessonOf(course, "m1").lede.push({ kind: "link", target: { kind: "lesson", lessonId: "zz" }, children: [{ kind: "text", text: "x" }] }); }).map((error) => error.field)).toEqual(["V10"]);
  });

  it("returns every fault in file then line order", () => {
    const errors = faults((course) => {
      firstStep(course, "t0").title = "";
      firstFile(course, "t0").lang = "python";
      firstStep(course, "setup").title = "";
      course.expected.steps = 9;
    }, "2.0.0");
    expect(errors.map((error) => `${error.file}:${error.line} ${error.field}`)).toEqual(["content/course.md:0 V28", "content/course.md:0 V30", `${SETUP}:65 V6`, `${T0}:19 V6`, `${T0}:30 V15`]);
  });
});
