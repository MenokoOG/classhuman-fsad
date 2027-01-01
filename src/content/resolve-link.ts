import { aboutPath, examMapsPath, filePath, finderPath, homePath, lessonPath, testedPath } from "../lib/routes.ts";
import type { LinkTarget, PageId } from "./types.ts";

/** The anchors the home page always has (spec 2.5). The laws and setup pages are 2 of its sections. */
export const HOME_ANCHORS: readonly string[] = ["path", "rules", "setup"];

/** Where each page file is shown. */
const PAGE_PATHS: Readonly<Record<PageId, string>> = {
  home: homePath(),
  laws: `${homePath()}#rules`,
  setup: `${homePath()}#setup`,
  "exam-maps": examMapsPath(),
  finder: finderPath(),
  tested: testedPath(),
  about: aboutPath(),
};

/** The lesson a reference file belongs to: `f-<lesson id>-<n>` (validator rule V4). */
export function lessonIdOfFile(fileId: string): string {
  return fileId.slice(2, fileId.lastIndexOf("-"));
}

/**
 * The href for a link target (spec 2.5). In-course links come back as
 * app-relative paths, and `next/link` adds the base path. A file on the page
 * the link sits on comes back as a bare `#f-K-N`.
 *
 * @param fromLessonId the lesson the link sits in, when it sits in one.
 */
export function resolveLink(target: LinkTarget, fromLessonId?: string): string {
  switch (target.kind) {
    case "https":
      return target.url;
    case "lesson":
      return lessonPath(target.lessonId);
    case "file": {
      const lessonId = lessonIdOfFile(target.fileId);
      return lessonId === fromLessonId ? `#${target.fileId}` : filePath(lessonId, target.fileId);
    }
    case "page": {
      const path = PAGE_PATHS[target.pageId];
      return target.anchor === null ? path : `${path.split("#")[0]}#${target.anchor}`;
    }
  }
}
