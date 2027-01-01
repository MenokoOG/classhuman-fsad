import { ContentError } from "./content-errors.ts";
import { parseBlocks } from "./parse-blocks.ts";
import { expectHeaderKeys, headerInline, headerValue, parseContentHeader } from "./parse-content-header.ts";
import type { ContentHeader, HeaderField } from "./parse-content-header.ts";
import { parseFinder } from "./parse-finder.ts";
import { isPageId } from "./parse-inline.ts";
import type { ContentPage, FinderPage, HomePage, SourceFile } from "./types.ts";

/** One page file, parsed. `id` tells the 3 page shapes apart. */
export type ParsedPage =
  | { readonly id: "home"; readonly page: HomePage }
  | { readonly id: "finder"; readonly page: FinderPage }
  | { readonly id: ContentPage["id"]; readonly page: ContentPage };

const BASE = ["kind", "id", "title"];
const HOME = [...BASE, "brand", "lede", "ctaStart", "ctaPath", "mapTitle", "mapIntro", "mapLabel", "pathTitle", "pathIntro"];

/** home.md: every string sits in the header, and the body is empty. */
function homePage(source: SourceFile, header: ContentHeader): HomePage {
  expectHeaderKeys(header, HOME);
  const text = (key: string): string => headerValue(header, key);
  const extra = source.lines.findIndex((line, index) => index >= header.bodyLine - 1 && line !== "") + 1;
  if (extra > 0) throw new ContentError(source.file, extra, "body", "home.md has no body; its text sits in the header");
  return {
    file: source.file,
    title: text("title"),
    brand: text("brand"),
    lede: headerInline(header, "lede"),
    ctaStart: text("ctaStart"),
    ctaPath: text("ctaPath"),
    mapTitle: text("mapTitle"),
    mapIntro: text("mapIntro"),
    mapLabel: text("mapLabel"),
    pathTitle: text("pathTitle"),
    pathIntro: headerInline(header, "pathIntro"),
  };
}

/** A page whose body is a block sequence. setup.md has no title (spec 2.3), so the key is an error there. */
function contentPage(source: SourceFile, header: ContentHeader, id: ContentPage["id"]): ContentPage {
  expectHeaderKeys(header, id === "setup" ? ["kind", "id"] : BASE);
  const blocks = parseBlocks(source.file, source.lines, header.bodyLine, source.lines.length, { section: "page", lessonId: null });
  return { file: source.file, id, title: id === "setup" ? null : headerValue(header, "title"), blocks };
}

/**
 * Parse one file under pages/. The header's `id` picks the shape: the home
 * page, the finder page (through `parseFinder`) or a page of blocks. The id
 * must equal the file name.
 *
 * @throws ContentError naming the file, the line and the key or block.
 */
export function parsePage(source: SourceFile): ParsedPage {
  const { file } = source;
  const header = parseContentHeader(source);
  const line = (key: string): number => (header.fields.get(key) as HeaderField).line;
  if (headerValue(header, "kind") !== "page") throw new ContentError(file, line("kind"), "kind", 'expected "page"');
  const id = headerValue(header, "id");
  if (!isPageId(id)) throw new ContentError(file, line("id"), "id", `"${id}" isn't a page; use home, laws, setup, exam-maps, finder, tested or about`);
  if (file.split("/").at(-1) !== `${id}.md`) throw new ContentError(file, line("id"), "id", `a page's id equals its file name; this file isn't ${id}.md`);
  if (id === "finder") return { id, page: parseFinder(source) };
  if (id === "home") return { id, page: homePage(source, header) };
  return { id, page: contentPage(source, header, id) };
}
