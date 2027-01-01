import { ContentError } from "./content-errors.ts";
import { HOME_ANCHORS } from "./resolve-link.ts";
import { courseLessons, placedTexts } from "./walk-course.ts";
import type { Course, LinkTarget } from "./types.ts";

/** The `https` grammar of spec 2.5: no space, quote, bracket or parenthesis. */
const HTTPS = /^https:\/\/[A-Za-z0-9\-._~/?#=&%+:@,;!]+$/;

/** Each page id with the anchors a link to it may name. */
function pageAnchors(course: Course): ReadonlyMap<string, readonly string[]> {
  const anchors = new Map<string, readonly string[]>([["home", HOME_ANCHORS], ["finder", []]]);
  for (const page of Object.values(course.pages)) {
    anchors.set(page.id, page.blocks.flatMap((block) => (block.kind === "heading" && block.anchor !== null ? [block.anchor] : [])));
  }
  return anchors;
}

/**
 * Check every link in the course against what it points at (validator rules
 * V10 to V13, spec 3.3): lessons and reference files that exist, pages that
 * declare the anchor, and `https` links that match the grammar.
 *
 * @returns every fault, in the order the links are found. Never throws.
 */
export function validateLinks(course: Course): ContentError[] {
  const lessons = courseLessons(course);
  const lessonIds = new Set(lessons.map((lesson) => lesson.id));
  const fileIds = new Set(lessons.flatMap((lesson) => lesson.files.map((file) => file.id)));
  const anchors = pageAnchors(course);

  /** The rule a target breaks and why, or `null`. */
  const check = (target: LinkTarget): readonly [string, string] | null => {
    if (target.kind === "lesson") return lessonIds.has(target.lessonId) ? null : ["V10", `the link lesson:${target.lessonId} names no lesson`];
    if (target.kind === "file") return fileIds.has(target.fileId) ? null : ["V11", `the link file:${target.fileId} names no reference file`];
    if (target.kind === "https") return HTTPS.test(target.url) ? null : ["V13", `"${target.url}" isn't an https link this course allows`];
    const declared = anchors.get(target.pageId);
    if (!declared) return ["V12", `the link page:${target.pageId} names no page`];
    if (target.anchor === null || declared.includes(target.anchor)) return null;
    return ["V12", `the link page:${target.pageId}#${target.anchor} names an anchor that page doesn't declare`];
  };

  const errors: ContentError[] = [];
  for (const { file, line, text } of placedTexts(course)) {
    for (const node of text) {
      const fault = node.kind === "link" ? check(node.target) : null;
      if (fault) errors.push(new ContentError(file, line, fault[0], fault[1]));
    }
  }
  return errors.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
}
