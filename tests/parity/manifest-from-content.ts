import { courseCounts } from "@/content/course-counts";
import type { Block, ContentPage, Course, Lesson, Stage } from "@/content/types";
import { courseLessons, lessonSteps } from "@/content/walk-course";
import { blockCode, blockEntry, blockLinks, hashParts, hashText, stepItemEntry } from "./content-blocks";
import type { EntryBlock } from "./content-blocks";
import { inlineText, linkTargets } from "./content-inline";
import type { ContentManifest, ManifestLesson, ManifestStage, ManifestTotals } from "./manifest-types";

/** The 1 place the site's wording differs from the source page on purpose: the copyright line, which gained a license line. */
const EXCEPTIONS = [{ id: "copyright-and-license", page: "about", block: 2 }] as const;

const isEntryBlock = (block: Block): block is EntryBlock => block.kind !== "steps" && block.kind !== "criteria";

function lessonEntry(lesson: Lesson): ManifestLesson {
  const header = [
    String(lesson.order),
    lesson.short,
    lesson.navLabel === lesson.short ? "" : lesson.navLabel,
    lesson.finderLabel ?? "",
    lesson.badgeSmall ? "small" : "",
    inlineText(lesson.lede),
  ];
  return {
    id: lesson.id,
    stageId: lesson.stageId,
    title: lesson.title,
    badge: lesson.badge,
    tag: lesson.tag,
    header: hashParts(header),
    teach: lesson.teach.filter(isEntryBlock).map(blockEntry),
    stepsColumn: lesson.steps.filter(isEntryBlock).map(blockEntry),
    steps: lessonSteps(lesson).map((step) => ({
      id: step.id,
      title: step.title,
      breakIt: step.breakIt,
      items: step.items.map(stepItemEntry),
      fix: hashText(inlineText(step.fix)),
    })),
    criteria: lesson.steps.flatMap((block) => (block.kind === "criteria" ? block.items.map((item) => hashText(inlineText(item.text))) : [])),
    links: [...linkTargets(lesson.lede), ...blockLinks(lesson.teach), ...blockLinks(lesson.steps)],
    files: lesson.files.map((file) => ({
      id: file.id,
      repo: file.repo,
      path: file.path,
      label: file.label,
      append: file.append,
      bytes: Buffer.byteLength(file.code, "utf8"),
      sha256: hashText(file.code),
    })),
  };
}

function stageEntry(stage: Stage): ManifestStage {
  const parts = [stage.id, String(stage.order), stage.title, stage.subject, stage.label, stage.repo, stage.startText];
  return { id: stage.id, hash: hashParts([...parts, inlineText(stage.blurb), inlineText(stage.afterThis), inlineText(stage.showYourLead)]) };
}

function totals(course: Course, lessons: readonly ManifestLesson[]): ManifestTotals {
  const pages: readonly ContentPage[] = Object.values(course.pages);
  const links = [
    ...lessons.flatMap((lesson) => lesson.links),
    ...pages.flatMap((page) => blockLinks(page.blocks)),
    ...course.stages.flatMap((stage) => [stage.blurb, stage.afterThis, stage.showYourLead].flatMap(linkTargets)),
    ...[course.home.lede, course.home.pathIntro, course.finder.intro].flatMap(linkTargets),
  ];
  const starts = (...prefixes: string[]): number => links.filter((target) => prefixes.some((prefix) => target.startsWith(prefix))).length;
  const code = [...courseLessons(course).flatMap((lesson) => [...lesson.teach, ...lesson.steps]), ...pages.flatMap((page) => page.blocks)];
  return {
    ...courseCounts(course),
    commands: code.reduce((count, block) => count + commandsIn(block), 0),
    httpsLinks: starts("https://"),
    courseLinks: starts("lesson:", "page:"),
    fileRefs: starts("file:"),
  };
}

/** How many commands a block holds: itself, a note's, or the ones in its steps. */
function commandsIn(block: Block): number {
  if (block.kind === "command") return 1;
  if (block.kind === "note") return block.command ? 1 : 0;
  if (block.kind !== "steps") return 0;
  return block.steps.flatMap((step) => step.items).filter((item) => item.kind === "command" || (item.kind === "note" && item.command !== null)).length;
}

/**
 * Build the parity manifest from the parsed content. The result must equal
 * the committed `manifest.json`, which was made from the source page, so a
 * reworded line, a moved link or a changed code byte shows as a difference.
 */
export function manifestFromContent(course: Course): ContentManifest {
  const lessons = courseLessons(course).map(lessonEntry);
  const { home, finder, pages } = course;
  const homeParts = [home.title, home.brand, inlineText(home.lede), home.ctaStart, home.ctaPath, home.mapTitle, home.mapIntro, home.mapLabel, home.pathTitle, inlineText(home.pathIntro)];
  const finderParts = [finder.title, inlineText(finder.intro), ...finder.situations.flatMap((each) => [each.text, ...each.hits.flatMap((hit) => [hit.lessonId, hit.title, hit.blurb])])];
  const page = (id: keyof typeof pages): string[] => pages[id].blocks.filter(isEntryBlock).map(blockEntry);
  return {
    formatVersion: 1,
    totals: totals(course, lessons),
    lessons,
    stages: course.stages.map(stageEntry),
    pages: { home: hashParts(homeParts), laws: page("laws"), setup: page("setup"), "exam-maps": page("exam-maps"), finder: hashParts(finderParts), tested: page("tested"), about: page("about") },
    map: hashParts(course.mapRows.flatMap((row) => [row.title, row.stageIds.join(",")])),
    exceptions: EXCEPTIONS,
  };
}

/** The code of every command and diagram in a lesson, then of its reference files, in document order. */
export function lessonCode(lesson: Lesson): string[] {
  return [...blockCode(lesson.teach), ...blockCode(lesson.steps), ...lesson.files.map((file) => file.code)];
}
