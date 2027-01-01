import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadCourse } from "@/content/load-course";
import type { Course } from "@/content/types";
import { trackedFiles } from "./support/tracked-files";

interface Requirement { readonly name: string; readonly extras: readonly string[]; readonly specifier: string }

/** The scripts' exports. They are plain JavaScript, so their shape is written down here. */
interface PlanModule { buildPlan(course: Course): object }
interface Locks {
  lessonDependencies(plan: object): object;
  lockFaults(lessons: object, committed: { pyproject: string; packageJson: string }): string[];
  pythonRequirement(spec: string): Requirement;
  tomlStrings(text: string, table: string, key: string): string[] | null;
}
interface LockSources { sourceFaults(committed: { uvLock: string; packageLock: string }): string[] }
interface NpmLock { readonly lockfileVersion: number; readonly packages: Record<string, { readonly version?: string; readonly dependencies?: Record<string, string>; readonly devDependencies?: Record<string, string> }> }

// Loaded by URL because the project does not type-check JavaScript files.
const load = (name: string): Promise<object> => import(/* @vite-ignore */ new URL(`../../scripts/rebuild/${name}.mjs`, import.meta.url).href);
const { buildPlan } = (await load("plan")) as PlanModule;
const locks = ({ ...(await load("locks")), ...(await load("lock-faults")), ...(await load("requirements")) }) as Locks;
const { sourceFaults } = (await load("lock-sources")) as LockSources;

const FOLDER = "rebuild/locks";
const read = (name: string): string => readFileSync(`${FOLDER}/${name}.txt`, "utf8");
const pyproject = read("rookery/pyproject.toml");
const uvLock = read("rookery/uv.lock");
const packageJson = read("rookery-ts/package.json");
const packageLock = read("rookery-ts/package-lock.json");
const npmLock = JSON.parse(packageLock) as NpmLock;
const manifest = JSON.parse(packageJson) as { readonly dependencies: Record<string, string>; readonly devDependencies: Record<string, string> };

/** Each `[[package]]` of the uv lock: its name and version. */
const locked = new Map([...uvLock.matchAll(/^\[\[package\]\]\nname = "([^"]+)"\nversion = "([^"]+)"/gm)].map((found) => [found[1] ?? "", found[2] ?? ""]));

describe("the lock files of the 2 lesson projects, as committed", () => {
  it("are 4 files under neutral names, so a dependency scanner doesn't read the lesson packages as the site's own", () => {
    const found = readdirSync(FOLDER, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => `${entry.parentPath}/${entry.name}`).sort();
    expect(found).toEqual([`${FOLDER}/rookery-ts/package-lock.json.txt`, `${FOLDER}/rookery-ts/package.json.txt`, `${FOLDER}/rookery/pyproject.toml.txt`, `${FOLDER}/rookery/uv.lock.txt`]);
    const manifests = trackedFiles().filter((path) => /(?:^|\/)(?:package(?:-lock)?\.json|pyproject\.toml|uv\.lock|requirements[^/]*\.txt)$/.test(path));
    expect(manifests).toEqual(["package-lock.json", "package.json"]);
  });

  it("list exactly what the lessons install: the names, the extras, and each version range a lesson wrote", () => {
    expect(locks.lockFaults(locks.lessonDependencies(buildPlan(loadCourse())), { pyproject, packageJson })).toEqual([]);
  });

  it("fetch every package from pypi.org or registry.npmjs.org, each file with a hash", () => {
    expect(sourceFaults({ uvLock, packageLock })).toEqual([]);
    expect(uvLock.match(/hash = "sha256:[0-9a-f]{64}"/g)?.length).toBeGreaterThan(1000);
  });

  it("keep what uv does with a package added more than once: the extras add up and the last version range stands", () => {
    const main = locks.tomlStrings(pyproject, "project", "dependencies") ?? [];
    const dev = locks.tomlStrings(pyproject, "dependency-groups", "dev") ?? [];
    // Added 3 times: plain, then with [bedrock], then with [vertex].
    expect(main.filter((entry) => entry.startsWith("anthropic"))).toEqual(["anthropic[bedrock,vertex]>=2.19,<3"]);
    // Added twice with no range, and once as types-PyYAML: uv writes 1 entry, the name in lower case, with a floor at the version it chose.
    expect(dev.filter((entry) => /^ruff\b/.test(entry))).toEqual([expect.stringMatching(/^ruff>=\d+\.\d+\.\d+$/)]);
    expect(dev.filter((entry) => /^types-pyyaml\b/i.test(entry))).toEqual([expect.stringMatching(/^types-pyyaml>=[\d.]+$/)]);
    expect([main.length, dev.length]).toEqual([23, 6]);
  });

  it("agree with each other: every listed package is locked at 1 version", () => {
    const listed = [...(locks.tomlStrings(pyproject, "project", "dependencies") ?? []), ...(locks.tomlStrings(pyproject, "dependency-groups", "dev") ?? [])].map((entry) => locks.pythonRequirement(entry).name);
    expect(listed.filter((name) => !locked.has(name))).toEqual([]);
    expect(locked.get("rookery")).toBe("0.2.0");
    expect(uvLock).toContain('requires-python = ">=3.12"');
    const root = npmLock.packages[""];
    expect(npmLock.lockfileVersion).toBe(3);
    expect(root?.dependencies).toEqual(manifest.dependencies);
    expect(root?.devDependencies).toEqual(manifest.devDependencies);
    expect(Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }).filter((name) => npmLock.packages[`node_modules/${name}`]?.version === undefined)).toEqual([]);
  });
});
