import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BASE_PATH } from "@/lib/site-config";

type Precache = Array<[path: string, revision: string]>;

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface BuildServiceWorker {
  readonly MAX_FILE_BYTES: number;
  urlPathFor(root: string, file: string): string;
  precacheFor(root: string): Promise<{ precache: Precache; bytes: number }>;
  versionFor(precache: Precache): string;
  fillTemplate(template: string, version: string, precache: Precache): string;
  main(root?: string, log?: (line: string) => void): Promise<{ version: string; files: number; bytes: number }>;
}

// Loaded by URL because the project does not type-check JavaScript files.
const scriptUrl = new URL("../../../scripts/build-service-worker.mjs", import.meta.url).href;
const builder = (await import(/* @vite-ignore */ scriptUrl)) as BuildServiceWorker;

const SCOPE = `${BASE_PATH}/`;
const revision = (content: string | Buffer): string => createHash("sha256").update(content).digest("hex").slice(0, 16);

let directory = "";
afterEach(() => rmSync(directory, { recursive: true, force: true }));

function makeOut(files: Record<string, string | Buffer>): string {
  directory = mkdtempSync(join(tmpdir(), "build-service-worker-"));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(directory, name, ".."), { recursive: true });
    writeFileSync(join(directory, name), content);
  }
  return directory;
}

const SITE = { "index.html": "home", "offline/index.html": "offline", "404.html": "missing", "_next/static/a b.js": "code" };

describe("urlPathFor", () => {
  it("answers a folder path from its index.html", () => {
    expect(builder.urlPathFor("/out", "/out/index.html")).toBe(SCOPE);
    expect(builder.urlPathFor("/out", "/out/lessons/m1/index.html")).toBe(`${SCOPE}lessons/m1/`);
  });

  it("keeps any other file name and encodes it", () => {
    expect(builder.urlPathFor("/out", "/out/404.html")).toBe(`${SCOPE}404.html`);
    expect(builder.urlPathFor("/out", "/out/_next/static/a b.js")).toBe(`${SCOPE}_next/static/a%20b.js`);
  });

  it("writes a name as a browser writes it in a request, so the worker finds the file it saved", () => {
    // The page router asks for a lesson's data under a name that holds "$". A browser sends that character as it is.
    const names = ["lessons/m1/__next.lessons.$d$lessonId.__PAGE__.txt", "stages/north-relay/__next.stages.$d$stageId.__PAGE__.txt", "_next/static/(group)/it's~a!b*c,d;e=f@g&h+i.js", "_next/static/caf\u00e9 [id].js"];
    for (const name of names) {
      const asked = new URL(`${SCOPE}${name}`, "https://example.test").pathname;
      expect(builder.urlPathFor("/out", `/out/${name}`), name).toBe(asked);
    }
    expect(builder.urlPathFor("/out", `/out/${names[0]}`)).toBe(`${SCOPE}${names[0]}`);
    expect(builder.urlPathFor("/out", `/out/${names[3]}`)).toBe(`${SCOPE}_next/static/caf%C3%A9%20[id].js`);
  });

  it("escapes the 4 characters that would end the path or change its meaning", () => {
    expect(builder.urlPathFor("/out", "/out/a/100%.txt")).toBe(`${SCOPE}a/100%25.txt`);
    expect(builder.urlPathFor("/out", "/out/a/what?.txt")).toBe(`${SCOPE}a/what%3F.txt`);
    expect(builder.urlPathFor("/out", "/out/a/b#c.txt")).toBe(`${SCOPE}a/b%23c.txt`);
    expect(builder.urlPathFor("/out", "/out/a/b\\c.txt")).toBe(`${SCOPE}a/b%5Cc.txt`);
    expect(builder.urlPathFor("/out", "/out/a/%24.txt")).toBe(`${SCOPE}a/%2524.txt`);
  });
});

describe("precacheFor", () => {
  it("lists every file with the first 16 hex digits of its SHA-256, sorted by file path", async () => {
    const { precache, bytes } = await builder.precacheFor(makeOut(SITE));
    expect(precache).toEqual([
      [`${SCOPE}404.html`, revision("missing")],
      [`${SCOPE}_next/static/a%20b.js`, revision("code")],
      [SCOPE, revision("home")],
      [`${SCOPE}offline/`, revision("offline")],
    ]);
    expect(bytes).toBe("missing".length + "code".length + "home".length + "offline".length);
  });

  it("leaves an older sw.js out of the list", async () => {
    const { precache } = await builder.precacheFor(makeOut({ ...SITE, "sw.js": "old worker" }));
    expect(precache.map(([path]) => path)).not.toContain(`${SCOPE}sw.js`);
    expect(precache).toHaveLength(4);
  });

  it("gives a file a new revision when its content changes", async () => {
    const before = (await builder.precacheFor(makeOut(SITE))).precache;
    writeFileSync(join(directory, "index.html"), "home, edited");
    const after = (await builder.precacheFor(directory)).precache;
    expect(after.map(([path]) => path)).toEqual(before.map(([path]) => path));
    expect(after.filter(([, hash], index) => hash !== before[index]?.[1]).map(([path]) => path)).toEqual([SCOPE]);
    expect(builder.versionFor(after)).not.toBe(builder.versionFor(before));
  });

  it("accepts a file of exactly 2 MiB", async () => {
    expect(builder.MAX_FILE_BYTES).toBe(2 * 1024 * 1024);
    const { bytes } = await builder.precacheFor(makeOut({ "index.html": "home", "offline/index.html": "offline", "big.bin": Buffer.alloc(builder.MAX_FILE_BYTES) }));
    expect(bytes).toBe(builder.MAX_FILE_BYTES + 11);
  });

  it("refuses a file 1 byte over 2 MiB and names it", async () => {
    const root = makeOut({ ...SITE, "big.bin": Buffer.alloc(builder.MAX_FILE_BYTES + 1) });
    await expect(builder.precacheFor(root)).rejects.toThrow(/big\.bin is over 2 MiB/);
  });

  it("refuses a build with no home page", async () => {
    await expect(builder.precacheFor(makeOut({ "offline/index.html": "offline" }))).rejects.toThrow(/no index\.html/);
  });

  it("refuses a build with no offline page", async () => {
    await expect(builder.precacheFor(makeOut({ "index.html": "home" }))).rejects.toThrow(new RegExp(`no ${SCOPE}offline/ page`));
  });
});

describe("versionFor", () => {
  it("is 16 hex digits that depend on the whole list", () => {
    const list: Precache = [[SCOPE, "aaaa"]];
    expect(builder.versionFor(list)).toMatch(/^[0-9a-f]{16}$/);
    expect(builder.versionFor(list)).toBe(builder.versionFor([[SCOPE, "aaaa"]]));
    expect(builder.versionFor([[SCOPE, "aaab"]])).not.toBe(builder.versionFor(list));
  });
});

describe("fillTemplate", () => {
  const template = 'const VERSION = "__VERSION__";\nconst SCOPE = "__SCOPE__";\nconst PRECACHE = __PRECACHE__;\n';

  it("fills in the 3 values as JSON", () => {
    expect(builder.fillTemplate(template, "abc", [[SCOPE, "h1"]])).toBe(
      `const VERSION = "abc";\nconst SCOPE = "${SCOPE}";\nconst PRECACHE = [["${SCOPE}","h1"]];\n`,
    );
  });

  it("fails when a placeholder is left over", () => {
    expect(() => builder.fillTemplate(`${template}// "__VERSION__" again\n`, "abc", [])).toThrow(/still holds a placeholder/);
  });
});

describe("main", () => {
  it("writes sw.js from the real template and reports what it kept", async () => {
    const root = makeOut(SITE);
    const lines: string[] = [];
    const { precache, bytes } = await builder.precacheFor(root);
    const result = await builder.main(root, (line) => lines.push(line));
    expect(result).toEqual({ version: builder.versionFor(precache), files: 4, bytes });
    const worker = readFileSync(join(root, "sw.js"), "utf8");
    expect(worker).toContain(`const VERSION = "${result.version}";`);
    expect(worker).toContain(`const SCOPE = "${SCOPE}";`);
    expect(worker).toContain(`const PRECACHE = ${JSON.stringify(precache)};`);
    expect(worker).toContain('const CACHE = "fsad-precache-v1";');
    expect(worker).not.toMatch(/__VERSION__|__SCOPE__|__PRECACHE__/);
    expect(lines).toEqual([`build-service-worker: version ${result.version}, 4 files, ${bytes} bytes to keep offline.`]);
  });

  it("lists a lesson's data file under the path a browser asks for", async () => {
    const name = "lessons/m1/__next.lessons.$d$lessonId.__PAGE__.txt";
    const root = makeOut({ ...SITE, [name]: "data" });
    await builder.main(root, () => {});
    const worker = readFileSync(join(root, "sw.js"), "utf8");
    expect(worker).toContain(JSON.stringify([`${SCOPE}${name}`, revision("data")]));
    expect(worker).not.toContain("%24");
  });

  it("writes the same worker twice from the same files", async () => {
    const root = makeOut(SITE);
    await builder.main(root, () => {});
    const first = readFileSync(join(root, "sw.js"), "utf8");
    await builder.main(root, () => {});
    expect(readFileSync(join(root, "sw.js"), "utf8")).toBe(first);
  });
});
