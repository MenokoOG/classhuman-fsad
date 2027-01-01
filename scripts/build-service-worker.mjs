// Write out/sw.js: the service worker template plus the list of every file
// in out/ with a hash of its content. Run it last in the build, after the
// Content Security Policy is written into the pages.
// Usage: node scripts/build-service-worker.mjs
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
// Node 24 strips types natively, so the TypeScript constant is imported as is.
import { BASE_PATH } from "../src/lib/site-config.ts";
import { isInvokedDirectly } from "./smoke-check.mjs";

const ROOT = resolve(fileURLToPath(new URL("../out", import.meta.url)));
const TEMPLATE = fileURLToPath(new URL("./service-worker-template.js", import.meta.url));
const SCOPE = `${BASE_PATH}/`;
const OUTPUT = "sw.js";
/** Browsers refuse a single cached response this large on some devices, and no course file should come near it. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

async function listFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await listFiles(path)));
    else found.push(path);
  }
  return found;
}

/** The characters that would end a path, or change what it means, if the URL parser read them as written. */
const PATH_BREAKERS = /[%?#\\]/g;

/**
 * The URL path the browser asks for to get a file of the build. A folder's index.html answers the folder path.
 *
 * The worker looks a request up by the path the browser sent. So the path here is written the
 * way a browser writes it: the URL parser does the encoding, and a character the parser leaves
 * alone, such as the "$" in the name of a lesson's data file, stays as it is.
 *
 * @param {string} root The build folder.
 * @param {string} file A file inside it.
 * @returns {string}
 */
export function urlPathFor(root, file) {
  const parts = relative(root, file).split(sep);
  if (parts.at(-1) === "index.html") parts[parts.length - 1] = "";
  // The leading "./" keeps a name with a colon from being read as a scheme.
  return new URL(`./${parts.map((part) => part.replace(PATH_BREAKERS, encodeURIComponent)).join("/")}`, `http://localhost${SCOPE}`).pathname;
}

/**
 * List every file of the build as [URL path, content hash], sorted by file path. The worker
 * stores each file under `path?__rev=hash`, so a changed file gets a new key. An older sw.js is left out.
 *
 * @param {string} root The build folder.
 * @returns {Promise<{ precache: Array<[string, string]>, bytes: number }>}
 * @throws {Error} when the home or offline page is missing, or a file is over 2 MiB.
 */
export async function precacheFor(root) {
  const files = (await listFiles(root)).filter((file) => relative(root, file) !== OUTPUT).sort();
  if (!files.some((file) => relative(root, file) === "index.html")) throw new Error(`build-service-worker: no index.html in ${root}. Run next build first.`);
  const precache = [];
  let bytes = 0;
  for (const file of files) {
    const content = await readFile(file);
    if (content.byteLength > MAX_FILE_BYTES) throw new Error(`build-service-worker: ${file} is over 2 MiB. Shrink it or leave it out on purpose.`);
    bytes += content.byteLength;
    precache.push([urlPathFor(root, file), createHash("sha256").update(content).digest("hex").slice(0, 16)]);
  }
  for (const required of [SCOPE, `${SCOPE}offline/`]) {
    if (!precache.some(([path]) => path === required)) throw new Error(`build-service-worker: the build has no ${required} page.`);
  }
  return { precache, bytes };
}

/**
 * The worker's version: it changes when any file is added, removed or edited.
 *
 * @param {ReadonlyArray<readonly [string, string]>} precache
 * @returns {string}
 */
export function versionFor(precache) {
  return createHash("sha256").update(JSON.stringify(precache)).digest("hex").slice(0, 16);
}

/**
 * Put the 3 values into the template.
 *
 * @param {string} template
 * @param {string} version
 * @param {ReadonlyArray<readonly [string, string]>} precache
 * @returns {string}
 * @throws {Error} when a placeholder is left over.
 */
export function fillTemplate(template, version, precache) {
  // Functions, so a "$" in a file name is never read as a replace pattern.
  const worker = template
    .replace('"__VERSION__"', () => JSON.stringify(version))
    .replace('"__SCOPE__"', () => JSON.stringify(SCOPE))
    .replace("__PRECACHE__", () => JSON.stringify(precache));
  if (worker.includes("__VERSION__") || worker.includes("__SCOPE__") || worker.includes("__PRECACHE__")) {
    throw new Error("build-service-worker: the template still holds a placeholder.");
  }
  return worker;
}

/**
 * Write sw.js into a build folder.
 *
 * @param {string} [root] The build folder. Defaults to out/.
 * @param {(line: string) => void} [log]
 * @returns {Promise<{ version: string, files: number, bytes: number }>}
 */
export async function main(root = ROOT, log = console.log) {
  const { precache, bytes } = await precacheFor(root);
  const version = versionFor(precache);
  await writeFile(join(root, OUTPUT), fillTemplate(await readFile(TEMPLATE, "utf8"), version, precache));
  log(`build-service-worker: version ${version}, ${precache.length} files, ${bytes} bytes to keep offline.`);
  return { version, files: precache.length, bytes };
}

if (isInvokedDirectly(process.argv[1], import.meta.url)) await main();
