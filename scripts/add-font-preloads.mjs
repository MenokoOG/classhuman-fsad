// Tell the browser about the 3 fonts every page starts with, in each built page.
// A stylesheet names its fonts, so without this the browser finds them only after
// the styles are in, draws the page in a system font first, and moves the text when
// the real one arrives. The build gives the font files hashed names, so the links
// are written after it. Runs before add-csp-hashes.mjs and the service worker build.
// Usage: node scripts/add-font-preloads.mjs
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
// Node 24 strips types natively, so the TypeScript constant is imported as is.
import { BASE_PATH } from "../src/lib/site-config.ts";
import { isInvokedDirectly } from "./smoke-check.mjs";

const ROOT = resolve(fileURLToPath(new URL("../out", import.meta.url)));
const MEDIA = "_next/static/media";

/** The body text, the bold text, and the headings. The other 4 font files aren't on the first screen of most pages. */
export const FIRST_FONTS = Object.freeze(["figtree-latin-400-normal", "figtree-latin-600-normal", "chakra-petch-latin-700-normal"]);

/**
 * The preload links for the built font files.
 *
 * @param {readonly string[]} names The file names in the build's media folder.
 * @returns {string}
 * @throws {Error} when a font has no file, or more than 1.
 */
export function preloadLinks(names) {
  return FIRST_FONTS.map((font) => {
    const found = names.filter((name) => name.startsWith(`${font}.`) && name.endsWith(".woff2"));
    if (found.length !== 1) throw new Error(`add-font-preloads: expected 1 woff2 file for ${font}, found ${found.length}.`);
    return `<link rel="preload" as="font" type="font/woff2" crossorigin="" href="${BASE_PATH}/${MEDIA}/${found[0]}"/>`;
  }).join("");
}

/**
 * A page with the links as the first thing after its charset line.
 *
 * @param {string} html
 * @param {string} links From `preloadLinks`.
 * @returns {string}
 * @throws {Error} when the page has no charset line to put them after.
 */
export function addLinks(html, links) {
  if (html.includes(links)) return html;
  const charset = /<meta charSet="utf-8"\/>/i.exec(html);
  if (!charset) throw new Error("add-font-preloads: a page has no charset line.");
  const at = charset.index + charset[0].length;
  return `${html.slice(0, at)}${links}${html.slice(at)}`;
}

/** Write the links into every page of a build folder. Returns how many pages it wrote. */
export async function main(root = ROOT, log = console.log) {
  const links = preloadLinks(await readdir(join(root, MEDIA)));
  const pages = (await readdir(root, { recursive: true })).filter((file) => file.endsWith(".html"));
  for (const page of pages) await writeFile(join(root, page), addLinks(await readFile(join(root, page), "utf8"), links));
  log(`add-font-preloads: named ${FIRST_FONTS.length} fonts in ${pages.length} pages`);
  return pages.length;
}

if (isInvokedDirectly(process.argv[1], import.meta.url)) await main();
