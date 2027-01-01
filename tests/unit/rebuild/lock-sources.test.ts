import { describe, expect, it } from "vitest";

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface LockSources { sourceFaults(committed: { uvLock: string; packageLock: string }): string[] }

// Loaded by URL because the project does not type-check JavaScript files.
const { sourceFaults } = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/lock-sources.mjs", import.meta.url).href)) as LockSources;

const HASH = "a".repeat(64);
const FILES = "https://files.pythonhosted.org/packages/4d/66";
const UV_LOCK = `version = 1
requires-python = ">=3.12"

[[package]]
name = "httpx"
version = "0.28.1"
source = { registry = "https://pypi.org/simple" }
sdist = { url = "${FILES}/httpx-0.28.1.tar.gz", hash = "sha256:${HASH}", size = 1 }
wheels = [
    { url = "${FILES}/httpx-0.28.1-py3-none-any.whl", hash = "sha256:${HASH}", size = 2 },
]

[[package]]
name = "rookery"
version = "0.2.0"
source = { virtual = "." }
dependencies = [
    { name = "httpx" },
]
`;
const entry = (more: Record<string, unknown> = {}): Record<string, unknown> => ({ version: "4.6.7", resolved: "https://registry.npmjs.org/zod/-/zod-4.6.7.tgz", integrity: "sha512-abc==", ...more });
const packageLock = (packages: Record<string, unknown>): string => JSON.stringify({ name: "rookery-ts", lockfileVersion: 3, packages: { "": { name: "rookery-ts" }, ...packages } });
const GOOD = { uvLock: UV_LOCK, packageLock: packageLock({ "node_modules/zod": entry() }) };

describe("sourceFaults", () => {
  it("finds no fault when every package comes from the 2 public registries with a hash", () => {
    expect(sourceFaults(GOOD)).toEqual([]);
  });

  it.each([
    ['source = { git = "https://example.com/httpx.git?rev=abc#abc" }', "a git repo"],
    ['source = { url = "https://example.com/httpx-0.28.1.tar.gz" }', "a bare link"],
    ['source = { path = "../httpx" }', "a local path"],
    ['source = { editable = "." }', "an editable install"],
    ['source = { registry = "https://pypi.example.com/simple" }', "another index"],
    ['source = { registry = "http://pypi.org/simple" }', "the index without TLS"],
  ])("refuses a Python package from %s (%s)", (source) => {
    const uvLock = UV_LOCK.replace('source = { registry = "https://pypi.org/simple" }', source);
    expect(sourceFaults({ ...GOOD, uvLock }).some((fault) => fault === `uv.lock line 7: a package that isn't from pypi.org: ${source}`)).toBe(true);
  });

  it("refuses a second project inside the lock", () => {
    const uvLock = UV_LOCK.replace('source = { registry = "https://pypi.org/simple" }', 'source = { virtual = "../other" }');
    expect(sourceFaults({ ...GOOD, uvLock })).toEqual(['uv.lock line 7: a package that isn\'t from pypi.org: source = { virtual = "../other" }']);
  });

  it("refuses a Python file from another host, and names the line", () => {
    const uvLock = UV_LOCK.replace(`${FILES}/httpx-0.28.1-py3-none-any.whl`, "https://files.example.com/httpx-0.28.1-py3-none-any.whl");
    expect(sourceFaults({ ...GOOD, uvLock })).toEqual(["uv.lock line 10: a file that isn't on files.pythonhosted.org with a SHA-256 hash"]);
    expect(sourceFaults({ ...GOOD, uvLock: UV_LOCK.replace("https://files.pythonhosted.org/", "https://files.pythonhosted.org.example.com/") })).toHaveLength(1);
  });

  it("refuses a Python file with no hash, or a weaker one", () => {
    expect(sourceFaults({ ...GOOD, uvLock: UV_LOCK.replace(`, hash = "sha256:${HASH}", size = 1`, ", size = 1") })).toEqual(["uv.lock line 8: a file that isn't on files.pythonhosted.org with a SHA-256 hash"]);
    expect(sourceFaults({ ...GOOD, uvLock: UV_LOCK.replace(`hash = "sha256:${HASH}", size = 2`, 'hash = "md5:abc", size = 2') })).toHaveLength(1);
  });

  it("refuses a package with no source line at all", () => {
    const uvLock = UV_LOCK.replace('source = { registry = "https://pypi.org/simple" }\n', "");
    expect(sourceFaults({ ...GOOD, uvLock })).toEqual(["uv.lock: 2 packages and 1 source lines"]);
  });

  it.each([
    [entry({ resolved: "https://example.com/zod-4.6.7.tgz" })],
    [entry({ resolved: "http://registry.npmjs.org/zod/-/zod-4.6.7.tgz" })],
    [entry({ resolved: "git+ssh://git@github.com/colinhacks/zod.git#abc" })],
    [entry({ resolved: "file:../zod" })],
    [entry({ resolved: undefined })],
    [entry({ integrity: undefined })],
    [entry({ integrity: "sha1-abc=" })],
    [{ resolved: "../zod", link: true }],
    ["zod"],
    [null],
  ])("refuses the npm entry %j", (bad) => {
    expect(sourceFaults({ ...GOOD, packageLock: packageLock({ "node_modules/zod": bad }) })).toEqual(["package-lock.json: node_modules/zod isn't from registry.npmjs.org with a SHA-512 hash"]);
  });

  it("passes a package that ships inside another package's archive", () => {
    expect(sourceFaults({ ...GOOD, packageLock: packageLock({ "node_modules/zod": entry(), "node_modules/npm/node_modules/abbrev": { version: "1.0.0", inBundle: true } }) })).toEqual([]);
  });

  it("says so when the npm lock isn't JSON or isn't an object", () => {
    expect(sourceFaults({ ...GOOD, packageLock: "{" })).toEqual(["package-lock.json: not JSON"]);
    expect(sourceFaults({ ...GOOD, packageLock: "[]" })).toEqual(["package-lock.json: not JSON"]);
    expect(sourceFaults({ ...GOOD, packageLock: "null" })).toEqual(["package-lock.json: not JSON"]);
  });

  it("reads a lock with no packages as holding no fault", () => {
    expect(sourceFaults({ uvLock: "version = 1\n", packageLock: "{}" })).toEqual([]);
    expect(sourceFaults({ uvLock: "", packageLock: '{"packages":{"":{}}}' })).toEqual([]);
  });

  it("lists every fault, both files", () => {
    const uvLock = UV_LOCK.replace('source = { registry = "https://pypi.org/simple" }', 'source = { path = "../x" }').replace(FILES, "https://x.example");
    expect(sourceFaults({ uvLock, packageLock: packageLock({ "node_modules/a": entry({ link: true }), "node_modules/b": entry() }) })).toHaveLength(3);
  });
});
