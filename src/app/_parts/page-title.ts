import type { ContentPage } from "@/content/types";

/**
 * The title a page file gives itself. Only the setup notes have none, and
 * they're a part of the home page, never a page of their own.
 *
 * @throws Error when the page has no title. That fails the build, so a page can't ship with an empty heading.
 */
export function pageTitle(page: Pick<ContentPage, "file" | "title">): string {
  if (page.title === null) throw new Error(`${page.file} has no title, and the page that shows it needs one.`);
  return page.title;
}
