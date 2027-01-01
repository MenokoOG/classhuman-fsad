// A command part to an allowed action, or a skip with a reason. The 10
// shapes below are everything the rebuild will ever act on. A part whose
// head is on the list but whose arguments aren't plain is an error, never a
// quiet skip: the lesson asked for something this script must not guess at.
import { RebuildError } from "./errors.mjs";

/** @typedef {import("./read-lines.mjs").Word} Word */

/** A path inside a repo. `repo` is null when the path is relative to the current repo. */
/** @typedef {{ repo: "rookery" | "rookery-ts" | null, path: string }} Place */

/**
 * @typedef {{ kind: "cd-repo", repo: "rookery" | "rookery-ts" }
 *   | { kind: "cd-up" }
 *   | { kind: "cd-other", target: string }
 *   | { kind: "mkdir", places: Place[] }
 *   | { kind: "touch", places: Place[] }
 *   | { kind: "copy", from: string }
 *   | { kind: "echo-append", text: string, file: ".gitignore" }
 *   | { kind: "uv-add", dev: boolean, specs: string[] }
 *   | { kind: "uv-sync" }
 *   | { kind: "npm-install", dev: boolean, specs: string[] }
 *   | { kind: "bicep-build", file: string, outfile: string }
 *   | { kind: "skip", reason: string }} Matched
 */

const NOT_LISTED = "not on the allowlist";
const HOME_REPO = /^~\/dev\/(rookery-ts|rookery)(?:\/(.*))?$/;
const PLAIN_PATH = /^[A-Za-z0-9._][A-Za-z0-9._-]*(?:\/[A-Za-z0-9._][A-Za-z0-9._-]*)*\/?$/;
const BRACES = /^([^{}]*)\{([^{}]+)\}([^{}]*)$/;
/** A Python requirement: a name, optional extras, optional version clauses. No URL, no path, no option. */
const PYTHON_SPEC = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?(?:\[[A-Za-z0-9._-]+(?:,[A-Za-z0-9._-]+)*\])?(?:(?:===?|[<>!~]=|[<>])[A-Za-z0-9.*+!-]+(?:,(?:===?|[<>!~]=|[<>])[A-Za-z0-9.*+!-]+)*)?$/;
/** An npm package: an optional scope, a name, an optional version or range. No URL, no path, no git ref, no option. */
const NPM_SPEC = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:@[~^]?\d[A-Za-z0-9.+-]*)?$/;
/** A name both tools would read as a file in the current folder, not as a package. */
const ARCHIVE = /\.(?:whl|egg|zip|tar|tgz|tbz2?|txz|tar\.[a-z0-9]+)$/i;

const bad = (detail) => new RebuildError(detail);

/** A plain relative path: letters, digits, dots, hyphens and `_`, with no `..` part and no leading slash, tilde or hyphen. */
function plainPath(text, what) {
  if (!PLAIN_PATH.test(text) || text.split("/").includes("..")) throw bad(`${what} isn't a plain relative path: ${text}`);
  return text.replace(/\/$/, "");
}

/** Where a path argument points: under one of the 2 repo roots by its home path, or relative to the current repo. */
function placeOf(text, what) {
  const home = HOME_REPO.exec(text);
  if (!home) return { repo: null, path: plainPath(text, what) };
  return { repo: home[1], path: home[2] ? plainPath(home[2], what) : "" };
}

/** Expand 1 brace group: `a/{b,c}` is `a/b` and `a/c`. More than 1 group, or a brace with no partner, is an error. */
function expandBraces(text) {
  const group = BRACES.exec(text);
  if (group) return (group[2] ?? "").split(",").map((item) => `${group[1]}${item}${group[3]}`);
  if (/[{}]/.test(text)) throw bad(`a brace group that can't be read: ${text}`);
  return [text];
}

/** An optional leading flag, then 1 or more specs that fit the grammar. */
function specsOf(args, flag, grammar, what) {
  const dev = args[0] === flag;
  const specs = dev ? args.slice(1) : args;
  if (specs.length === 0) throw bad(`${what} with nothing to install`);
  for (const spec of specs) {
    if (ARCHIVE.test(spec)) throw bad(`${what} with an argument that names an archive file, and only a package name is allowed: ${spec}`);
    if (!grammar.test(spec)) throw bad(`${what} with an argument that isn't a plain package spec: ${spec}`);
  }
  return { dev, specs };
}

const ROWS = [
  {
    head: ["cd"],
    match(args) {
      if (args.length !== 1) throw bad("cd takes exactly 1 folder");
      const [target = ""] = args;
      const home = HOME_REPO.exec(target);
      if (home && home[2] === undefined) return { kind: "cd-repo", repo: home[1] };
      return target === ".." ? { kind: "cd-up" } : { kind: "cd-other", target };
    },
  },
  {
    head: ["mkdir", "-p"],
    match(args) {
      if (args.length === 0) throw bad("mkdir -p with no folder");
      return { kind: "mkdir", places: args.flatMap(expandBraces).map((text) => placeOf(text, "a folder")) };
    },
  },
  {
    head: ["touch"],
    match(args) {
      if (args.length === 0) throw bad("touch with no file");
      const places = args.map((text) => placeOf(text, "a file"));
      if (places.some((place) => place.path === "")) throw bad("touch on a repo folder");
      return { kind: "touch", places };
    },
  },
  {
    head: ["cp", "-r"],
    match(args) {
      const [from = "", to] = args;
      if (args.length !== 2 || to !== "." || !from.startsWith("../rookery/")) throw bad("cp -r must be exactly: cp -r ../rookery/<folder> .");
      return { kind: "copy", from: plainPath(from.slice("../rookery/".length), "the folder to copy") };
    },
  },
  {
    head: ["uv", "add"],
    match: (args) => ({ kind: "uv-add", ...specsOf(args, "--dev", PYTHON_SPEC, "uv add") }),
  },
  {
    head: ["uv", "sync"],
    match(args) {
      if (args.length > 0) throw bad("uv sync takes no argument here");
      return { kind: "uv-sync" };
    },
  },
  {
    head: ["npm", "install"],
    // A bare `npm install` installs what package.json already lists. The rebuild runs its own installs, so it's left out.
    match: (args) => (args.length === 0 ? { kind: "skip", reason: NOT_LISTED } : { kind: "npm-install", ...specsOf(args, "-D", NPM_SPEC, "npm install") }),
  },
  {
    head: ["az", "bicep", "build"],
    match(args) {
      const [fileFlag, file = "", outFlag, outfile = ""] = args;
      if (args.length !== 4 || fileFlag !== "--file" || outFlag !== "--outfile") throw bad("az bicep build must be exactly: az bicep build --file <a> --outfile <b>");
      if (!file.endsWith(".bicep") || !outfile.endsWith(".json")) throw bad("az bicep build must read a .bicep file and write a .json file");
      return { kind: "bicep-build", file: plainPath(file, "the Bicep file"), outfile: plainPath(outfile, "the compiled file") };
    },
  },
];

/** `echo "<text>" >> .gitignore` and nothing else. Any other echo is left out, as a line that prints a variable is. */
function matchEcho(words) {
  const [, text, arrow, file] = words;
  const fits = words.length === 4 && text?.quoted === "all" && !text.hit && arrow?.raw === ">>" && file?.raw === ".gitignore";
  return fits ? { kind: "echo-append", text: text.text, file: ".gitignore" } : { kind: "skip", reason: NOT_LISTED };
}

/**
 * Match one command part against the allowlist.
 *
 * @param {readonly Word[]} words The part's words, from `readParts`.
 * @returns {Matched} An action, or a skip when the part's head is on no row.
 * @throws {RebuildError} when the head is on a row and the rest isn't plain: a shell character, an option, a path that climbs out.
 */
export function matchPart(words) {
  const plain = (word) => word !== undefined && word.quoted === "none" && !word.hit;
  if (plain(words[0]) && words[0].text === "echo") return matchEcho(words);
  const row = ROWS.find(({ head }) => head.every((text, index) => plain(words[index]) && words[index].text === text));
  if (!row) return { kind: "skip", reason: NOT_LISTED };
  const hit = words.find((word) => word.hit);
  if (hit) throw bad(`a shell character in an allowed command: ${hit.raw}`);
  return row.match(words.slice(row.head.length).map((word) => word.text));
}
