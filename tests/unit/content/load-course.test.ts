import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ContentErrors } from "@/content/content-errors";
import { loadCourse } from "@/content/load-course";
import { writeRoot } from "../../fixtures/course/small-course";
import { smallCourseFiles } from "../../fixtures/course/small-course-files";

const ABOUT = "content/pages/about.md";
const roots: string[] = [];

/** A temp repo root holding the small course with `edit` applied. Removed after the test. */
function rootWith(edit: (files: Record<string, string | Uint8Array>) => void = () => undefined, packageJson?: string | null): string {
  const files: Record<string, string | Uint8Array> = smallCourseFiles();
  edit(files);
  const root = writeRoot(files, packageJson);
  roots.push(root);
  return root;
}

/** The messages of the `ContentErrors` that `loadCourse` throws for this root. */
function thrown(root: string): string[] {
  try {
    loadCourse(root);
  } catch (error) {
    expect(error).toBeInstanceOf(ContentErrors);
    return (error as ContentErrors).errors.map((each) => each.message);
  }
  throw new Error("expected ContentErrors, and nothing was thrown");
}

const replaceIn = (file: string, from: string, to: string) => (files: Record<string, string | Uint8Array>) => {
  files[file] = (files[file] as string).replace(from, to);
};

afterEach(() => {
  vi.restoreAllMocks();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("loadCourse", () => {
  it("loads, validates and returns the course", () => {
    const course = loadCourse(rootWith());
    expect(course).toMatchObject({ id: "fsad", version: "1.0.0", file: "content/course.md" });
    expect(course.stages.map((stage) => stage.lessons.map((lesson) => lesson.file))).toEqual([
      ["content/stages/01-wake-the-rookery/lessons/setup.md", "content/stages/01-wake-the-rookery/lessons/m1.md"],
      ["content/stages/02-raise-the-second-nest/lessons/t0.md"],
    ]);
  });

  it("reads the folder once per process", () => {
    const root = rootWith();
    const first = loadCourse(root);
    rmSync(join(root, "content"), { recursive: true });
    expect(loadCourse(join(root, "."))).toBe(first);
  });

  it("reads the working folder when no root is given", () => {
    vi.spyOn(process, "cwd").mockReturnValue(rootWith());
    expect(loadCourse().id).toBe("fsad");
  });

  it("pass 1: stops on a layout fault, before the text is read", () => {
    const root = rootWith((files) => {
      files["content/notes.txt"] = "a note\t";
      files[ABOUT] = "no final newline";
    });
    expect(thrown(root)).toEqual(["content/notes.txt: V1: this file isn't part of the content layout; remove it"]);
  });

  it("pass 1: reports a folder that isn't part of the layout, and a missing content folder", () => {
    const root = rootWith();
    mkdirSync(join(root, "content/stages/01-wake-the-rookery/quizzes"));
    expect(thrown(root)).toEqual(["content/stages/01-wake-the-rookery/quizzes/: V1: this folder isn't part of the content layout; remove it"]);
    const empty = writeRoot({});
    roots.push(empty);
    expect(thrown(empty)).toHaveLength(9);
    expect(thrown(empty)[0]).toBe("content/course.md: V29: this file is missing");
  });

  it("lets a listing failure that isn't a missing folder through", () => {
    const root = writeRoot({});
    roots.push(root);
    writeFileSync(join(root, "content"), "a file where the folder goes");
    expect(() => loadCourse(root)).toThrow(/ENOTDIR/);
  });

  it("pass 2: stops on a text fault, before anything is parsed", () => {
    const root = rootWith((files) => {
      replaceIn(ABOUT, "Copyright.", "Copy]right. ")(files);
    });
    expect(thrown(root)).toEqual([`${ABOUT}:7: V27: trailing space; remove it`]);
  });

  it("pass 2: reports a file that isn't UTF-8, and a file that can't be read", () => {
    const root = rootWith((files) => {
      files[ABOUT] = new Uint8Array([0x2d, 0x2d, 0x2d, 0x0a, 0xff, 0xfe, 0x0a]);
    });
    rmSync(join(root, "content/pages/laws.md"));
    symlinkSync(join(root, "nowhere.md"), join(root, "content/pages/laws.md"));
    const messages = thrown(root);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toBe(`${ABOUT}: file: this file isn't valid UTF-8`);
    expect(messages[1]).toMatch(/^content\/pages\/laws\.md: file: this file can't be read \(.*ENOENT/);
  });

  it("pass 3: stops on a parse fault, 1 per file, before the course is validated", () => {
    const root = rootWith((files) => {
      replaceIn(ABOUT, "Copyright.", "Copy]right.")(files);
      replaceIn("content/pages/tested.md", "All of it", "All *of it")(files);
      replaceIn("content/course.md", "steps: 5", "steps: 50")(files);
    });
    expect(thrown(root)).toEqual([`${ABOUT}:7: paragraph: a lone ] isn't allowed; write \\]`, "content/pages/tested.md:7: paragraph: emphasis holds text and code only; write a literal [ as \\["]);
  });

  it("pass 4: reports every fault that needs the whole course", () => {
    const root = rootWith((files) => {
      replaceIn("content/course.md", "steps: 5", "steps: 50")(files);
      replaceIn("content/pages/tested.md", "page:about", "lesson:m9")(files);
    }, JSON.stringify({ version: "1.2.3" }));
    expect(thrown(root)).toEqual([
      "content/course.md: V28: the header says steps: 50, and the content has 5",
      "content/course.md: V30: the course version is 1.0.0, and package.json says 1.2.3",
      "content/pages/tested.md:7: V10: the link lesson:m9 names no lesson",
    ]);
  });

  it("doesn't keep a course that failed", () => {
    const root = rootWith(replaceIn("content/course.md", "steps: 5", "steps: 50"));
    expect(thrown(root)).toHaveLength(1);
    writeFileSync(join(root, "content/course.md"), smallCourseFiles()["content/course.md"] as string);
    expect(loadCourse(root).expected.steps).toBe(5);
  });

  it.each([
    ["is missing", null, /^package\.json: version: this file can't be read \(.*ENOENT/],
    ["isn't JSON", "{ version", /^package\.json: version: this file can't be read \(/],
    ["has no version", JSON.stringify({ name: "x" }), /^package\.json: version: this file has no "version" text$/],
    ["isn't an object", "null", /^package\.json: version: this file has no "version" text$/],
  ])("reports a package.json that %s", (_name, packageJson, message) => {
    const messages = thrown(rootWith(undefined, packageJson));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatch(message);
  });
});
