import { lineOf } from "./source-lines.ts";
import type { Block, Course, InlineText, Lesson, Step } from "./types.ts";

/** A block with the content file it sits in. `lesson` is null on a page. */
export interface PlacedBlock { readonly file: string; readonly lesson: Lesson | null; readonly block: Block }

/** One run of inline text with where it sits. `line` is 0 only when no parser placed the text. `field` names the key or block kind. */
export interface PlacedText { readonly file: string; readonly line: number; readonly field: string; readonly text: InlineText }

type LineText = Omit<PlacedText, "file">;

/** Every lesson, in course order. */
export function courseLessons(course: Course): Lesson[] {
  return course.stages.flatMap((stage) => stage.lessons);
}

/** Every step of a lesson, in order. */
export function lessonSteps(lesson: Lesson): Step[] {
  return lesson.steps.flatMap((block) => (block.kind === "steps" ? block.steps : []));
}

/** A block, then the blocks inside it: a note's command, and the blocks a step holds. */
function withNested(block: Block): Block[] {
  if (block.kind === "note") return block.command ? [block, block.command] : [block];
  if (block.kind !== "steps") return [block];
  const found: Block[] = [block];
  for (const item of block.steps.flatMap((step) => step.items)) {
    if (item.kind !== "file-ref" && item.kind !== "sub-label" && item.kind !== "check") found.push(...withNested(item));
  }
  return found;
}

/** Every block of the course, nested ones included: the lessons in course order, then the 5 block pages. */
export function placedBlocks(course: Course): PlacedBlock[] {
  const placed: PlacedBlock[] = [];
  for (const lesson of courseLessons(course)) {
    for (const block of [...lesson.teach, ...lesson.steps].flatMap(withNested)) placed.push({ file: lesson.file, lesson, block });
  }
  for (const page of Object.values(course.pages)) {
    for (const block of page.blocks.flatMap(withNested)) placed.push({ file: page.file, lesson: null, block });
  }
  return placed;
}

/**
 * The inline text a block holds itself, each run with its own file line.
 * Nested blocks aren't followed. A note's paragraph and a step's `Fix: ` sit
 * below their block's first line, so their line comes from the line table.
 */
function blockTexts(block: Block): LineText[] {
  const { kind: field, line } = block;
  const rows = (texts: readonly InlineText[], first: number): LineText[] => texts.map((text, index) => ({ line: first + index, field, text }));
  switch (block.kind) {
    case "paragraph":
    case "small":
    case "quote":
      return [{ line, field, text: block.text }];
    case "note":
      return [{ line: lineOf(block.text) || line, field, text: block.text }];
    case "list":
      return rows(block.items, line);
    case "docs":
      return rows(block.items.map((item) => [item.link]), line + 1);
    case "facts":
      return rows(block.rows.map((row) => row.text), line + 1);
    case "criteria":
      return rows(block.items.map((item) => item.text), line + 1);
    case "reveal":
      return rows([block.question, block.answer], line);
    case "table":
      return [
        ...block.head.map((text) => ({ line, field, text })),
        ...block.rows.flatMap((row, index) => (row.kind === "group" ? [row.text] : row.cells).map((text) => ({ line: line + 2 + index, field, text }))),
      ];
    case "steps":
      return block.steps.flatMap((step) => [
        ...step.items.flatMap((item) => (item.kind === "check" ? [{ line: item.line, field: "Check", text: item.text }] : [])),
        { line: lineOf(step.fix) || step.line, field: "Fix", text: step.fix },
      ]);
    default:
      return [];
  }
}

/** Every run of inline text in the course: header values, stage paragraphs and every block. */
export function placedTexts(course: Course): PlacedText[] {
  const header = (file: string, field: string, text: InlineText): PlacedText => ({ file, line: lineOf(text), field, text });
  return [
    header(course.home.file, "lede", course.home.lede),
    header(course.home.file, "pathIntro", course.home.pathIntro),
    header(course.finder.file, "paragraph", course.finder.intro),
    ...course.stages.flatMap((stage) => [
      header(stage.file, "Blurb", stage.blurb),
      header(stage.file, "After this you can", stage.afterThis),
      header(stage.file, "Show your lead", stage.showYourLead),
    ]),
    ...courseLessons(course).map((lesson) => header(lesson.file, "lede", lesson.lede)),
    ...placedBlocks(course).flatMap(({ file, block }) => blockTexts(block).map((text) => ({ file, ...text }))),
  ];
}
