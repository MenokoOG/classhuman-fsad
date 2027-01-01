import { ContentError } from "./content-errors.ts";
import { parseCourseFile } from "./parse-course.ts";
import { parseLesson } from "./parse-lesson.ts";
import { parsePage } from "./parse-page.ts";
import { parseStage } from "./parse-stage.ts";
import type { ContentPage, Course, FinderPage, HomePage, Lesson, RepoName, SourceFile, Stage } from "./types.ts";

/** The course when every file parsed, else `null` with 1 error per broken file, in file order. */
export interface Assembled { readonly course: Course | null; readonly errors: readonly ContentError[] }

type BlockPages = Course["pages"];

const PAGE_IDS = ["home", "laws", "setup", "exam-maps", "finder", "tested", "about"] as const;
const STAGE_FILE = /^(content\/stages\/[^/]+\/)stage\.md$/;
const REPO_LINE = /^repo: (rookery|rookery-ts)$/;
const byOrder = (a: { order: number; file: string }, b: { order: number; file: string }): number => a.order - b.order || (a.file < b.file ? -1 : 1);

/**
 * Run the parsers over every content file and join the results into a
 * `Course` (pass 3 of spec 3.3). A parser throws on the first fault in its
 * file. That error is kept and the next file is parsed, so 1 run names every
 * broken file.
 *
 * @param sources every content file. The layout is taken as checked (rules V1 and V29).
 * @throws whatever a parser throws that isn't a `ContentError`.
 */
export function assembleCourse(sources: readonly SourceFile[]): Assembled {
  const errors: ContentError[] = [];
  const byFile = new Map(sources.map((source) => [source.file, source]));
  /** Parse 1 file. A content fault is kept and gives `null`. */
  const attempt = <Parsed>(file: string, parse: (source: SourceFile) => Parsed): Parsed | null => {
    try {
      const source = byFile.get(file);
      if (!source) throw new ContentError(file, 0, "file", "this file is missing");
      return parse(source);
    } catch (error) {
      if (!(error instanceof ContentError)) throw error;
      errors.push(error);
      return null;
    }
  };

  const courseFile = attempt("content/course.md", parseCourseFile);

  const stages: Stage[] = [];
  for (const source of sources) {
    const folder = STAGE_FILE.exec(source.file)?.[1];
    if (folder === undefined) continue;
    const stage = attempt(source.file, parseStage);
    // A broken stage.md still names its repo most of the time, and then its lessons can be checked in the same run.
    const repo = stage?.repo ?? source.lines.map((line) => REPO_LINE.exec(line)?.[1]).find((name) => name !== undefined);
    if (repo === undefined) continue;
    const owner = { id: stage?.id ?? "", repo: repo as RepoName };
    const lessons = sources
      .filter((lesson) => lesson.file.startsWith(`${folder}lessons/`))
      .map((lesson) => attempt(lesson.file, (lessonSource) => parseLesson(lessonSource, owner)))
      .filter((lesson): lesson is Lesson => lesson !== null);
    if (stage) stages.push({ ...stage, lessons: lessons.sort(byOrder) });
  }

  let home: HomePage | null = null;
  let finder: FinderPage | null = null;
  const pages: Partial<{ -readonly [Id in keyof BlockPages]: ContentPage }> = {};
  for (const id of PAGE_IDS) {
    const parsed = attempt(`content/pages/${id}.md`, parsePage);
    if (parsed?.id === "home") home = parsed.page;
    else if (parsed?.id === "finder") finder = parsed.page;
    else if (parsed) pages[parsed.id] = parsed.page;
  }

  errors.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  const { laws, setup, tested, about } = pages;
  const examMaps = pages["exam-maps"];
  if (errors.length > 0 || !courseFile || !home || !finder || !laws || !setup || !examMaps || !tested || !about) return { course: null, errors };
  return { course: { ...courseFile, stages: stages.sort(byOrder), home, finder, pages: { laws, setup, "exam-maps": examMaps, tested, about } }, errors };
}
