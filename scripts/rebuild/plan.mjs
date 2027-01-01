// The course as an ordered list of actions: file writes, allowed commands,
// skipped commands and the test counts to check. Building the plan reads
// content only, through the site's own parser, and runs nothing.
import { statedCounts } from "../../src/content/stated-counts.ts";
import { lessonSteps } from "../../src/content/walk-course.ts";
import { matchPart } from "./commands.mjs";
import { RebuildError } from "./errors.mjs";
import { readParts } from "./read-lines.mjs";

const PYTHON_REPO = "rookery";
const TYPESCRIPT_REPO = "rookery-ts";
/** The one command line a step uses to run a single test file. */
const FILE_TEST = /^uv run pytest (tests\/[A-Za-z0-9_./-]+\.py) -q$/;
/** Which repo an action needs the lesson to be standing in. */
const NEEDS_REPO = { "uv-add": PYTHON_REPO, "uv-sync": PYTHON_REPO, "npm-install": TYPESCRIPT_REPO, copy: TYPESCRIPT_REPO };
/** A `cd` target that only goes down, by 1 or more named folders. */
const DOWN = /^[A-Za-z0-9_][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_][A-Za-z0-9._-]*)*\/?$/;

/**
 * @typedef {{ lessonId: string, stepId: string }} Where
 * @typedef {Where & { type: "write", fileId: string, repo: string, path: string, append: boolean, code: string }} WriteAction
 * @typedef {Where & { type: "run", text: string, repo: string, action: import("./commands.mjs").Matched }} RunAction
 * @typedef {Where & { type: "skip", text: string, reason: string }} SkipAction
 * @typedef {Where & { type: "count", kind: "python-suite" | "python-file" | "typescript-suite", passed: number, skipped: number, testFile: string | null }} CountAction
 * @typedef {{ type: "typescript-check", lessonId: string }} TypeScriptCheckAction
 * @typedef {WriteAction | RunAction | SkipAction | CountAction | TypeScriptCheckAction} Action
 * @typedef {{ breakSteps: number, notes: number, outsideSteps: number, python: number }} NeverRead Command fences the replay never opens, by where they sit.
 */

/** The same error, with the lesson, the step and the line in front. */
function located(cause, where, text) {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return new RebuildError(`${where.lessonId}, step ${where.stepId}: "${text}": ${detail}`);
}

/** A reference file's path inside its repo: a leading repo folder is dropped. */
function pathInRepo(file) {
  return file.path.startsWith(`${file.repo}/`) ? file.path.slice(file.repo.length + 1) : file.path;
}

/** The test file a step runs on its own: the step holds exactly 1 such command line. */
function testFileOf(step, where) {
  const lines = step.items.flatMap((item) => (item.kind === "command" && item.lang === "bash" ? item.code.split("\n") : []));
  const found = lines.flatMap((line) => FILE_TEST.exec(line.trim())?.[1] ?? []);
  if (found.length !== 1) throw new RebuildError(`${where.lessonId}, step ${where.stepId}: the step states a count for 1 test file and holds ${found.length} lines that run one`);
  return found[0];
}

/** How many folders a `cd` goes down, or null when that can't be counted from the text. */
function depthOf(target) {
  return DOWN.test(target) ? target.split("/").filter(Boolean).length : null;
}

/**
 * Follow a `cd` the rebuild doesn't act on, and say why its line is skipped.
 * A span keeps its depth, so it ends only when the lesson is back where it
 * began. When the depth can't be counted, the span lasts to the step's end.
 */
function walkSpan(state, matched) {
  const { span } = state;
  if (matched.kind === "cd-other") {
    const down = depthOf(matched.target);
    if (span === null) state.span = { target: matched.target, depth: down };
    else span.depth = span.depth === null || down === null ? null : span.depth + down;
    return "a folder the rebuild doesn't follow";
  }
  if (span === null) {
    state.span = { target: "..", depth: null };
    return "a folder the rebuild doesn't follow";
  }
  if (span.depth !== null) span.depth -= 1;
  if (span.depth !== 0) return `still inside cd ${span.target}`;
  state.span = null;
  return `the end of cd ${span.target}`;
}

/** Read one bash fence of a step into actions. `state` carries the current repo and the folder a `cd` walked into. */
function planFence(code, where, state, actions) {
  for (const part of readParts(code)) {
    const skip = (reason) => actions.push({ type: "skip", ...where, text: part.text, reason });
    if (part.kind === "quoted") {
      skip(`a quoted command over ${part.lines} lines`);
      continue;
    }
    if (state.span !== null && part.words[0]?.text !== "cd") {
      skip(`inside cd ${state.span.target}`);
      continue;
    }
    let matched;
    try {
      matched = matchPart(part.words);
    } catch (cause) {
      throw located(cause, where, part.text);
    }
    if (matched.kind === "skip") skip(matched.reason);
    else if (matched.kind === "cd-other" || matched.kind === "cd-up") skip(walkSpan(state, matched));
    else {
      if (matched.kind === "cd-repo") Object.assign(state, { repo: matched.repo, span: null });
      const needs = NEEDS_REPO[matched.kind];
      if (needs && needs !== state.repo) throw located(`this command needs the current repo to be ${needs}, and it is ${state.repo}`, where, part.text);
      const places = "places" in matched ? { places: matched.places.map((place) => ({ repo: place.repo ?? state.repo, path: place.path })) } : {};
      actions.push({ type: "run", ...where, text: part.text, repo: state.repo, action: { ...matched, ...places } });
    }
  }
}

/** One lesson's actions. The current repo starts as the stage's and lasts until the lesson ends. */
function planLesson(stage, lesson, counts, actions, neverRead) {
  const files = new Map(lesson.files.map((file) => [file.id, file]));
  const state = { repo: stage.repo, span: null };
  for (const block of [...lesson.teach, ...lesson.steps]) {
    if (block.kind === "command") neverRead.outsideSteps += 1;
    if (block.kind === "note" && block.command) neverRead.notes += 1;
  }
  let wroteTypeScript = false;
  for (const step of lessonSteps(lesson)) {
    const where = { lessonId: lesson.id, stepId: step.id };
    state.span = null;
    for (const item of step.items) {
      if (item.kind === "file-ref") {
        const file = files.get(item.fileId);
        if (!file) throw new RebuildError(`${lesson.id}, step ${step.id}: no reference file ${item.fileId}`);
        wroteTypeScript ||= file.repo === TYPESCRIPT_REPO;
        actions.push({ type: "write", ...where, fileId: file.id, repo: file.repo, path: pathInRepo(file), append: file.append, code: file.code });
      } else if (item.kind === "note" && item.command) neverRead.notes += 1;
      else if (item.kind !== "command") continue;
      else if (step.breakIt) neverRead.breakSteps += 1;
      else if (item.lang !== "bash") neverRead.python += 1;
      else planFence(item.code, where, state, actions);
    }
  }
  for (const count of counts) {
    const where = { lessonId: lesson.id, stepId: count.stepId };
    const step = lessonSteps(lesson).find((each) => each.id === count.stepId);
    actions.push({ type: "count", ...where, kind: count.kind, passed: count.passed, skipped: count.skipped, testFile: count.kind === "python-file" ? testFileOf(step, where) : null });
  }
  if (wroteTypeScript && !counts.some((count) => count.kind === "typescript-suite")) actions.push({ type: "typescript-check", lessonId: lesson.id });
}

/**
 * The whole course as actions, in course order: for each lesson, each
 * step's items in order, then the lesson's stated count. Only bash fences
 * that sit directly in a plain step are read. Files are written in every
 * step kind.
 *
 * @param {import("../../src/content/types.ts").Course} course
 * @returns {{ actions: Action[], neverRead: NeverRead }}
 * @throws {RebuildError} naming the lesson, the step and the line, when an allowed command has a bad argument or sits in the wrong repo.
 */
export function buildPlan(course) {
  const counts = statedCounts(course);
  const actions = [];
  const neverRead = { breakSteps: 0, notes: 0, outsideSteps: 0, python: 0 };
  for (const stage of course.stages) {
    for (const lesson of stage.lessons) planLesson(stage, lesson, counts.filter((count) => count.lessonId === lesson.id), actions, neverRead);
  }
  return { actions, neverRead };
}
