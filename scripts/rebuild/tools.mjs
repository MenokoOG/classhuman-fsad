// Find and verify what the rebuild runs beyond Node: uv, Python and the
// Bicep CLI. Each is pinned in rebuild/tools.json by version, release URL
// and the SHA-256 its vendor published. The downloads sit in .tools/
// (git-ignored). Every run checks the 3 hashes again and unpacks into its own
// temp home, so a run never executes a file an earlier run could have changed.
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { RebuildError } from "./errors.mjs";
import { childEnv, LIMITS, run } from "./run.mjs";

export const TOOL_NAMES = Object.freeze(["uv", "python", "bicep"]);
const PINS = "rebuild/tools.json";
const DOWNLOADS = ".tools";
const RELEASE_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/[\w.%+/-]+$/;
const PLAIN_NAME = /^[\w.+-]+$/;
const INSIDE_PATH = /^[\w.+-]+(?:\/[\w.+-]+)*$/;
const RULES = {
  version: (value) => /^\d+\.\d+\.\d+$/.test(value),
  url: (value) => RELEASE_URL.test(value),
  sha256: (value) => /^[0-9a-f]{64}$/.test(value),
  file: (value) => PLAIN_NAME.test(value) && !value.startsWith("."),
  unpack: (value) => value === "tar.gz" || value === "none",
  binary: (value) => INSIDE_PATH.test(value) && !value.split("/").includes(".."),
};

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * Read and check rebuild/tools.json.
 *
 * @param {string} root The repo root.
 * @returns {Record<"uv" | "python" | "bicep", { version: string, url: string, sha256: string, file: string, unpack: "tar.gz" | "none", binary: string }>}
 * @throws {RebuildError} when the file can't be read, names another set of tools, or holds a value that doesn't fit.
 */
export function readPins(root) {
  let pins;
  try {
    pins = JSON.parse(readFileSync(join(root, PINS), "utf8"));
  } catch (cause) {
    throw new RebuildError(`${PINS} can't be read (${cause instanceof Error ? cause.message : String(cause)})`);
  }
  const names = Object.keys(pins ?? {});
  for (const name of TOOL_NAMES) if (!names.includes(name)) throw new RebuildError(`${PINS} has no entry for ${name}`);
  for (const name of names) if (!TOOL_NAMES.includes(name)) throw new RebuildError(`${PINS} names a tool the rebuild doesn't use: ${name}`);
  for (const name of TOOL_NAMES) {
    for (const [field, fits] of Object.entries(RULES)) {
      const value = pins[name]?.[field];
      if (typeof value !== "string" || !fits(value)) throw new RebuildError(`${PINS}: ${name}: ${field} doesn't fit (${JSON.stringify(value)})`);
    }
  }
  return pins;
}

/** Fetch one release file. The vendor's hash is checked by the caller, so a redirect to the vendor's file host is followed. */
async function fetchBytes(url) {
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(LIMITS.toolMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Download what is pinned into .tools/. A file that is already there with
 * the right hash is kept. Each download gets 60 seconds and 1 try.
 *
 * @param {string} root The repo root.
 * @param {{ download?: (url: string) => Promise<Uint8Array>, log?: (line: string) => void }} [options]
 * @throws {RebuildError} naming the tool, when a download fails or its hash differs. Nothing is kept from a bad download.
 */
export async function installTools(root, { download = fetchBytes, log = console.log } = {}) {
  const pins = readPins(root);
  mkdirSync(join(root, DOWNLOADS), { recursive: true });
  for (const name of TOOL_NAMES) {
    const pin = pins[name];
    const target = join(root, DOWNLOADS, pin.file);
    if (existsSync(target) && sha256(readFileSync(target)) === pin.sha256) {
      log(`rebuild: ${name} ${pin.version} is already in ${DOWNLOADS}/ and passes its hash`);
      continue;
    }
    let bytes;
    try {
      bytes = await download(pin.url);
    } catch (cause) {
      throw new RebuildError(`${name}: the download failed (${cause instanceof Error ? cause.message : String(cause)}): ${pin.url}`);
    }
    const found = sha256(bytes);
    if (found !== pin.sha256) throw new RebuildError(`${name}: the download's SHA-256 is ${found}, and ${PINS} pins ${pin.sha256}`);
    writeFileSync(`${target}.part`, bytes);
    renameSync(`${target}.part`, target);
    log(`rebuild: ${name} ${pin.version} downloaded, sha256 ${found}`);
  }
}

/** Check one download against its pin, then put its program under `into`. */
async function unpack(root, name, pin, into, env) {
  const source = join(root, DOWNLOADS, pin.file);
  if (!existsSync(source)) throw new RebuildError(`${name} is missing: ${DOWNLOADS}/${pin.file} isn't there. Run "node scripts/rebuild.mjs --install-tools".`);
  if (sha256(readFileSync(source)) !== pin.sha256) throw new RebuildError(`${name} fails its hash: ${DOWNLOADS}/${pin.file} isn't the file ${PINS} pins. Run "node scripts/rebuild.mjs --install-tools".`);
  rmSync(into, { recursive: true, force: true });
  mkdirSync(join(into, dirname(pin.binary)), { recursive: true });
  const program = join(into, pin.binary);
  if (pin.unpack === "none") {
    copyFileSync(source, program);
    chmodSync(program, 0o755);
    return program;
  }
  const result = await run("tar", ["-xzf", source, "-C", into, "--strip-components=1"], { cwd: into, env, timeoutMs: LIMITS.toolMs });
  if (result.code !== 0 || !existsSync(program)) throw new RebuildError(`${name} can't be unpacked: ${result.failure ?? result.stderr.trim()}`);
  return program;
}

/** Run a tool's `--version` and require the pinned version in what it prints. */
async function versionOf(name, program, expected, home, env) {
  const result = await run(program, ["--version"], { cwd: home, env, timeoutMs: LIMITS.toolMs });
  const printed = `${result.stdout}${result.stderr}`.trim().split("\n")[0] ?? "";
  if (result.code !== 0) throw new RebuildError(`${name} doesn't run: ${result.failure ?? printed}`);
  if (expected !== null && !printed.split(/[\s()]+/).includes(expected)) throw new RebuildError(`${name} reports "${printed}", and ${PINS} pins ${expected}`);
  return expected ?? printed;
}

/**
 * Verify the 3 downloads, unpack them into the run's home and read back
 * every version. Node is the one running this script, and npm is the one beside it.
 *
 * @param {string} root The repo root.
 * @param {string} home The run's own temp home. The tools land in `home/tools`.
 * @returns {Promise<{ uv: string, python: string, bicep: string, node: string, npm: string, env: Record<string, string>, versions: Record<string, string> }>}
 *   `env` is the whole environment of every child process.
 * @throws {RebuildError} with exit code 2 and the tool's name, when a tool is missing, fails its hash or reports another version.
 */
export async function prepareTools(root, home) {
  const pins = readPins(root);
  const wanted = readFileSync(join(root, ".nvmrc"), "utf8").trim();
  if (process.versions.node.split(".")[0] !== wanted) throw new RebuildError(`node is ${process.versions.node}, and .nvmrc asks for Node ${wanted}`);
  const node = process.execPath;
  const npm = join(dirname(node), "npm");
  if (!existsSync(npm)) throw new RebuildError(`npm is missing: it isn't beside ${node}`);

  const place = (name) => join(home, "tools", name);
  const env = childEnv({ path: [place("uv"), dirname(node), "/usr/local/bin", "/usr/bin", "/bin"].join(":"), home, python: join(place("python"), pins.python.binary) });
  const programs = {};
  const versions = { node: process.versions.node };
  for (const name of TOOL_NAMES) {
    programs[name] = await unpack(root, name, pins[name], place(name), env);
    versions[name] = await versionOf(name, programs[name], pins[name].version, home, name === "bicep" ? bicepEnv(env) : env);
  }
  versions.npm = await versionOf("npm", npm, null, home, env);
  return { uv: programs.uv, python: programs.python, bicep: programs.bicep, node, npm, env, versions };
}

/** The Bicep CLI is a .NET program. This one extra setting lets it start on a machine with no ICU libraries. */
export function bicepEnv(env) {
  return { ...env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1" };
}
