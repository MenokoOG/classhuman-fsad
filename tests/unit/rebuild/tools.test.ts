import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

interface Pin { readonly version: string; readonly url: string; readonly sha256: string; readonly file: string; readonly unpack: "tar.gz" | "none"; readonly binary: string }
type Pins = Record<"uv" | "python" | "bicep", Pin>;
interface Tools { readonly uv: string; readonly python: string; readonly bicep: string; readonly node: string; readonly npm: string; readonly env: Record<string, string>; readonly versions: Record<string, string> }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface ToolsModule {
  readonly TOOL_NAMES: readonly string[];
  readPins(root: string): Pins;
  installTools(root: string, options?: { download?: (url: string) => Promise<Uint8Array>; log?: (line: string) => void }): Promise<void>;
  prepareTools(root: string, home: string): Promise<Tools>;
}

// Loaded by URL because the project does not type-check JavaScript files.
const tools = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/tools.mjs", import.meta.url).href)) as ToolsModule;

const REPO = process.cwd();
const sha = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

let directory = "";
afterEach(() => rmSync(directory, { recursive: true, force: true }));

/** A program that prints one line, as a shell script. */
const script = (line: string): string => `#!/bin/sh\necho "${line}"\n`;

/** A tar.gz with one top folder, as the real uv and Python downloads have. */
function archive(work: string, name: string, files: Record<string, string>): Buffer {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(work, name, path, ".."), { recursive: true });
    writeFileSync(join(work, name, path), content);
    chmodSync(join(work, name, path), 0o755);
  }
  execFileSync("tar", ["-czf", join(work, `${name}.tar.gz`), "-C", work, name]);
  return readFileSync(join(work, `${name}.tar.gz`));
}

/** A fake repo root: the pins file, the Node version file, and the 3 downloads as stand-ins that print the pinned versions. */
function fakeRoot(lines: { uv?: string; python?: string; bicep?: string } = {}): { root: string; home: string; downloads: Record<string, Buffer>; pins: Pins } {
  directory = mkdtempSync(join(tmpdir(), "rebuild-tools-"));
  const root = join(directory, "root");
  const work = join(directory, "work");
  const home = join(directory, "home");
  for (const folder of [join(root, "rebuild"), work, home]) mkdirSync(folder, { recursive: true });
  const downloads: Record<string, Buffer> = {
    uv: archive(work, "uv-x86_64", { uv: script(lines.uv ?? "uv 1.2.3 (x86_64-unknown-linux-gnu)"), uvx: script("uvx") }),
    python: archive(work, "python", { "bin/python3.13": script(lines.python ?? "Python 3.13.99") }),
    bicep: Buffer.from(script(lines.bicep ?? "Bicep CLI version 0.9.1 (abc123)")),
  };
  const pin = (name: string, version: string, unpack: Pin["unpack"], binary: string): Pin => ({
    version,
    url: `https://github.com/example/${name}/releases/download/${version}/${name}`,
    sha256: sha(downloads[name] ?? Buffer.alloc(0)),
    file: `${name}-${version}${unpack === "none" ? "" : ".tar.gz"}`,
    unpack,
    binary,
  });
  const pins: Pins = { uv: pin("uv", "1.2.3", "tar.gz", "uv"), python: pin("python", "3.13.99", "tar.gz", "bin/python3.13"), bicep: pin("bicep", "0.9.1", "none", "bicep") };
  writeFileSync(join(root, "rebuild", "tools.json"), JSON.stringify(pins));
  writeFileSync(join(root, ".nvmrc"), `${process.versions.node.split(".")[0]}\n`);
  return { root, home, downloads, pins };
}

function place(root: string, pins: Pins, downloads: Record<string, Buffer>): void {
  mkdirSync(join(root, ".tools"), { recursive: true });
  for (const name of tools.TOOL_NAMES) writeFileSync(join(root, ".tools", pins[name as keyof Pins].file), downloads[name] ?? "");
}

const rewritePins = (root: string, change: (pins: Record<string, Record<string, unknown>>) => void): void => {
  const pins = JSON.parse(readFileSync(join(root, "rebuild", "tools.json"), "utf8")) as Record<string, Record<string, unknown>>;
  change(pins);
  writeFileSync(join(root, "rebuild", "tools.json"), JSON.stringify(pins));
};

describe("the pins this repo commits", () => {
  const pins = tools.readPins(REPO);

  it("name uv, Python and the Bicep CLI, each with a version, a release URL on github.com and a SHA-256", () => {
    expect(Object.keys(pins)).toEqual(["uv", "python", "bicep"]);
    for (const pin of Object.values(pins)) {
      expect(pin.url).toMatch(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\//);
      expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(pin.url).toContain(pin.version);
    }
    expect(new Set(Object.values(pins).map((pin) => pin.sha256)).size).toBe(3);
  });

  it("run on 64-bit Linux, as CI and the build machine do", () => {
    expect(pins.uv.url).toContain("x86_64-unknown-linux-gnu");
    expect(pins.python.url).toContain("x86_64-unknown-linux-gnu");
    expect(pins.bicep.url).toMatch(/bicep-linux-x64$/);
  });
});

describe("readPins", () => {
  it.each([
    ["a URL on another host", (pins: Record<string, Record<string, unknown>>) => { pins.uv!.url = "https://example.com/uv.tar.gz"; }, /uv.*url/],
    ["a plain http URL", (pins: Record<string, Record<string, unknown>>) => { pins.bicep!.url = "http://github.com/a/b/releases/download/v1/bicep"; }, /bicep.*url/],
    ["a hash that isn't 64 hex digits", (pins: Record<string, Record<string, unknown>>) => { pins.python!.sha256 = "abc"; }, /python.*sha256/],
    ["a file name with a folder in it", (pins: Record<string, Record<string, unknown>>) => { pins.uv!.file = "../uv.tar.gz"; }, /uv.*file/],
    ["a binary path that climbs out", (pins: Record<string, Record<string, unknown>>) => { pins.python!.binary = "../bin/python"; }, /python.*binary/],
    ["an unknown way to unpack", (pins: Record<string, Record<string, unknown>>) => { pins.uv!.unpack = "zip"; }, /uv.*unpack/],
    ["a missing tool", (pins: Record<string, Record<string, unknown>>) => { delete pins.bicep; }, /bicep/],
    ["a tool nobody asked for", (pins: Record<string, Record<string, unknown>>) => { pins.extra = {}; }, /extra/],
  ])("refuses %s", (_name, change, message) => {
    const { root } = fakeRoot();
    rewritePins(root, change);
    expect(() => tools.readPins(root)).toThrow(message);
  });

  it("says so when the pins file is missing or isn't JSON", () => {
    const { root } = fakeRoot();
    writeFileSync(join(root, "rebuild", "tools.json"), "{");
    expect(() => tools.readPins(root)).toThrow(/rebuild\/tools\.json/);
    rmSync(join(root, "rebuild", "tools.json"));
    expect(() => tools.readPins(root)).toThrow(/rebuild\/tools\.json/);
  });
});

describe("installTools", () => {
  it("downloads each pinned file into .tools/ and keeps it when the hash fits", async () => {
    const { root, downloads, pins } = fakeRoot();
    const asked: string[] = [];
    await tools.installTools(root, { download: async (url) => { asked.push(url); return downloads[url.split("/").at(-1) ?? ""] ?? Buffer.alloc(0); }, log: () => {} });
    expect(asked).toEqual([pins.uv.url, pins.python.url, pins.bicep.url]);
    expect(readdirSync(join(root, ".tools")).sort()).toEqual([pins.bicep.file, pins.python.file, pins.uv.file].sort());
    expect(sha(readFileSync(join(root, ".tools", pins.bicep.file)))).toBe(pins.bicep.sha256);
  });

  it("downloads nothing that is already there with the right hash", async () => {
    const { root, downloads, pins } = fakeRoot();
    place(root, pins, downloads);
    writeFileSync(join(root, ".tools", pins.python.file), "stale");
    const asked: string[] = [];
    await tools.installTools(root, { download: async (url) => { asked.push(url); return downloads.python ?? Buffer.alloc(0); }, log: () => {} });
    expect(asked).toEqual([pins.python.url]);
    expect(sha(readFileSync(join(root, ".tools", pins.python.file)))).toBe(pins.python.sha256);
  });

  it("stops at a download whose hash differs, names the tool and leaves no file behind", async () => {
    const { root, pins } = fakeRoot();
    await expect(tools.installTools(root, { download: async () => Buffer.from("not the release"), log: () => {} })).rejects.toThrow(/uv: the download's SHA-256 is [0-9a-f]{64}, and rebuild\/tools\.json pins [0-9a-f]{64}/);
    expect(existsSync(join(root, ".tools", pins.uv.file))).toBe(false);
  });

  it("names the tool when the download itself fails", async () => {
    const { root } = fakeRoot();
    await expect(tools.installTools(root, { download: async () => { throw new Error("HTTP 404"); }, log: () => {} })).rejects.toThrow(/uv: the download failed \(HTTP 404\)/);
  });
});

describe("prepareTools", () => {
  it("checks each hash, unpacks into the run's own home and reads back each version", async () => {
    const { root, home, downloads, pins } = fakeRoot();
    place(root, pins, downloads);
    const ready = await tools.prepareTools(root, home);
    expect(ready.uv).toBe(join(home, "tools", "uv", "uv"));
    expect(ready.python).toBe(join(home, "tools", "python", "bin", "python3.13"));
    expect(ready.bicep).toBe(join(home, "tools", "bicep", "bicep"));
    expect(ready.node).toBe(process.execPath);
    expect(existsSync(ready.npm)).toBe(true);
    expect(ready.versions).toMatchObject({ uv: "1.2.3", python: "3.13.99", bicep: "0.9.1", node: process.versions.node });
    expect(ready.versions.npm).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("builds the short environment: the run's tools first on PATH, the pinned Python, and the run's own home", async () => {
    const { root, home, downloads, pins } = fakeRoot();
    place(root, pins, downloads);
    const { env, python, node } = await tools.prepareTools(root, home);
    expect(Object.keys(env).sort()).toEqual(["CI", "HOME", "LANG", "PATH", "UV_CACHE_DIR", "UV_PYTHON", "npm_config_cache"]);
    expect(env.PATH).toBe(`${join(home, "tools", "uv")}:${join(node, "..")}:/usr/local/bin:/usr/bin:/bin`);
    expect(env.UV_PYTHON).toBe(python);
    expect(env.HOME).toBe(home);
  });

  it("stops with the tool's name when a download is missing", async () => {
    const { root, home, downloads, pins } = fakeRoot();
    place(root, pins, downloads);
    rmSync(join(root, ".tools", pins.bicep.file));
    await expect(tools.prepareTools(root, home)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(/bicep is missing.*--install-tools/) as unknown });
  });

  it("stops with the tool's name when a file fails its hash", async () => {
    const { root, home, downloads, pins } = fakeRoot();
    place(root, pins, downloads);
    writeFileSync(join(root, ".tools", pins.uv.file), "tampered");
    await expect(tools.prepareTools(root, home)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(/uv fails its hash/) as unknown });
  });

  it("stops when a tool reports another version than the pinned one", async () => {
    const { root, home, downloads, pins } = fakeRoot({ bicep: "Bicep CLI version 0.9.10 (abc123)" });
    place(root, pins, downloads);
    await expect(tools.prepareTools(root, home)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(/bicep reports "Bicep CLI version 0\.9\.10 \(abc123\)", and rebuild\/tools\.json pins 0\.9\.1/) as unknown });
  });

  it("stops when Node isn't the major version the repo asks for", async () => {
    const { root, home, downloads, pins } = fakeRoot();
    place(root, pins, downloads);
    writeFileSync(join(root, ".nvmrc"), "7\n");
    await expect(tools.prepareTools(root, home)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(/Node 7/) as unknown });
  });
});
