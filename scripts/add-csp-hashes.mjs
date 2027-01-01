// Add a Content Security Policy to every HTML file in out/.
//
// GitHub Pages cannot send response headers, so the policy is a <meta> tag.
// Next.js writes inline <script> tags into each page, and a static export
// cannot use nonces. This script hashes every inline script of a page and
// allows exactly those hashes, so 'unsafe-inline' is never needed.
// Run it after `next build` and before the service worker is built, because
// the service worker records a hash of each finished file. See ADR 0004.
// Usage: node scripts/add-csp-hashes.mjs
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isInvokedDirectly } from "./smoke-check.mjs";

const ROOT = resolve(fileURLToPath(new URL("../out", import.meta.url)));
/**
 * A script element, read the way a browser reads one: tag names in any letter case, a quoted
 * attribute value that may hold ">", and a closing tag that may hold white space. Group 1 is
 * the attributes and group 2 is the text. The hashes and the style scan both use this one
 * pattern, so the scan can't leave out a script that gets no hash.
 */
const SCRIPT = /<script((?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?)>([\s\S]*?)<\/script\s*>/gi;
const QUOTED = /"[^"]*"|'[^']*'/g;
/** A src attribute, once the quoted values are gone. With one, the browser loads the file and never runs the text. */
const SRC = /\ssrc(?=[\s=]|$)/i;
/** A style element, or a style attribute in either kind of quotes. */
const INLINE_STYLE = /<style[\s>]|\sstyle\s*=\s*["']/i;
const CHARSET = '<meta charSet="utf-8"/>';
const MARKER = 'http-equiv="Content-Security-Policy"';

/**
 * The policy for one page, given the hashes of its inline scripts.
 *
 * @param {ReadonlyArray<string>} hashes Base64 SHA-256 digests.
 * @returns {string}
 */
export function policyFor(hashes) {
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...hashes.map((hash) => `'sha256-${hash}'`)].join(" ")}`,
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join("; ");
}

/**
 * The base64 SHA-256 digest of each inline script of a page, in page order, each one once.
 * A script with src is loaded from this origin and needs no hash.
 *
 * @param {string} html
 * @returns {string[]}
 */
export function inlineScriptHashes(html) {
  const inline = [...html.matchAll(SCRIPT)].filter((match) => !SRC.test(match[1].replace(QUOTED, "")));
  return [...new Set(inline.map((match) => createHash("sha256").update(match[2], "utf8").digest("base64")))];
}

/**
 * Look for a style element or a style attribute, which `style-src 'self'` would block.
 * Script elements are taken out first: the page data inside them holds lesson code, and
 * lesson code may hold the text style=. Code in the visible HTML can't match, because
 * React and highlight.js escape quotes and angle brackets in text.
 *
 * @param {string} html
 * @returns {string | null} The text that matched, or null when the page is clean.
 */
export function findInlineStyle(html) {
  return INLINE_STYLE.exec(html.replace(SCRIPT, ""))?.[0] ?? null;
}

/**
 * Return the page with its policy written right after the charset tag: early enough to
 * cover every script, and it keeps the charset in the first bytes.
 *
 * @param {string} html
 * @returns {string}
 * @throws {Error} when the page already has a policy, has no charset tag or holds an inline style.
 */
export function addPolicy(html) {
  if (html.includes(MARKER)) throw new Error("already has a policy. Build from a clean out/.");
  if (!html.includes(CHARSET)) throw new Error("has no charset tag to anchor the policy.");
  const style = findInlineStyle(html);
  if (style !== null) throw new Error(`has an inline style, which the policy would block. Found ${JSON.stringify(style.trim())}.`);
  const meta = `<meta ${MARKER} content="${policyFor(inlineScriptHashes(html))}"/>`;
  // A function, so a "$" in the policy or the page is never read as a replace pattern.
  return html.replace(CHARSET, () => `${CHARSET}${meta}`);
}

async function htmlFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await htmlFiles(path)));
    else if (entry.name.endsWith(".html")) found.push(path);
  }
  return found;
}

/**
 * Write a policy into every HTML file under a folder. Stops at the first page it can't do, and names it.
 *
 * @param {string} [root] The folder to walk. Defaults to out/.
 * @param {(line: string) => void} [log]
 * @returns {Promise<{ pages: number, scripts: number }>}
 */
export async function main(root = ROOT, log = console.log) {
  const files = await htmlFiles(root);
  if (files.length === 0) throw new Error(`add-csp-hashes: no HTML files in ${root}. Run next build first.`);
  let scripts = 0;
  for (const file of files) {
    const html = await readFile(file, "utf8");
    let page;
    try {
      page = addPolicy(html);
    } catch (error) {
      throw new Error(`add-csp-hashes: ${file} ${error instanceof Error ? error.message : String(error)}`, { cause: error });
    }
    scripts += inlineScriptHashes(html).length;
    await writeFile(file, page);
  }
  log(`add-csp-hashes: wrote a policy into ${files.length} pages, ${scripts} inline script hashes in all.`);
  return { pages: files.length, scripts };
}

if (isInvokedDirectly(process.argv[1], import.meta.url)) await main();
