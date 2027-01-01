import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Course } from "@/content/types";
import { cleanUp, tempFolder, tempWorkspace } from "./support/fakes";
import type { Workspace } from "./support/fakes";
import { tinyCourse } from "./support/tiny-course";

interface Requirement { readonly extras: readonly string[]; readonly specifier: string }
interface LessonDependencies {
  readonly python: { readonly main: Map<string, Requirement>; readonly dev: Map<string, Requirement>; readonly appended: readonly string[] };
  readonly typescript: { readonly manifest: Record<string, unknown>; readonly dependencies: readonly string[]; readonly devDependencies: readonly string[] };
}
interface Plan { readonly actions: readonly unknown[] }

/** The scripts' exports. They are plain JavaScript, so their shape is written down here. */
interface Locks {
  readonly LOCK_FILES: readonly { readonly repo: string; readonly name: string }[];
  lockPath(root: string, file: { repo: string; name: string }): string;
  pythonRequirement(spec: string): { name: string; extras: string[]; specifier: string };
  npmName(spec: string): string;
  tomlStrings(text: string, table: string, key: string): string[] | null;
  lessonDependencies(plan: Plan): LessonDependencies;
  lockFaults(lessons: LessonDependencies, committed: { pyproject: string; packageJson: string }): string[];
  applyLocks(root: string, plan: Plan, workspace: Workspace): void;
  writeLocks(root: string, workspace: Workspace): void;
}
interface PlanModule { buildPlan(course: Course): Plan }

// Loaded by URL because the project does not type-check JavaScript files.
const load = async (name: string): Promise<object> => (await import(/* @vite-ignore */ new URL(`../../../scripts/rebuild/${name}.mjs`, import.meta.url).href)) as object;
const locks = { ...(await load("locks")), ...(await load("lock-faults")), ...(await load("requirements")) } as Locks;
const { buildPlan } = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/plan.mjs", import.meta.url).href)) as PlanModule;

afterEach(cleanUp);

const SETUP = `[project]
name = "rookery"
requires-python = ">=3.12"
dependencies = ["fastapi>=0.166,<0.167", "httpx>=0.28"]

[dependency-groups]
dev = ["mypy>=1.13", "pytest>=8.3"]

[tool.mypy]
files = ["server", "tests"]
`;
const OVERRIDES = '[[tool.mypy.overrides]]\nmodule = ["boto3", "boto3.*"]\nignore_missing_imports = true\n';
const MANIFEST = { name: "rookery-ts", private: true, engines: { node: ">=24" }, scripts: { check: "tsc --noEmit", test: "vitest run" } };

/** A course with the install lines the real one has in kind: bare names, ranges, extras added over 3 lessons, dev groups, scoped npm names. */
const course = (): Course =>
  tinyCourse([
    {
      repo: "rookery",
      lessons: [
        { id: "setup", steps: [{ items: ["file f-setup-1", "$ uv sync"] }], files: [{ id: "f-setup-1", path: "pyproject.toml", code: SETUP }] },
        { id: "l1", steps: [{ items: ["$ uv add --dev ruff", "$ uv add pymongo"] }] },
        { id: "c1", steps: [{ items: ['$ uv add "anthropic>=2.19,<3"', "$ cd ~/dev/rookery-ts\nnpm install @anthropic-ai/sdk@^1.19"] }] },
        { id: "c10", steps: [{ items: ['$ uv add "anthropic[bedrock]>=2.19,<3"'] }] },
        { id: "c11", steps: [{ items: ['$ uv add "anthropic[vertex]>=2.19,<3"'] }] },
        { id: "w0", steps: [{ items: ['$ uv add "boto3>=1.45,<2" strands-agents', "$ uv add --dev pyyaml types-PyYAML ruff", "file f-w0-1"] }], files: [{ id: "f-w0-1", path: "pyproject.toml", append: true, code: OVERRIDES }] },
      ],
    },
    {
      repo: "rookery-ts",
      lessons: [{ id: "t0", steps: [{ items: ["file f-t0-1", "$ npm install zod@^4", "$ npm install -D typescript@^7 vitest@^5 @types/node@24"] }], files: [{ id: "f-t0-1", path: "package.json", code: JSON.stringify(MANIFEST, null, 2) }] }],
    },
  ]);

/** The pyproject file uv leaves after those lines, and the package.json npm leaves. */
const PYPROJECT = `[project]
name = "rookery"
requires-python = ">=3.12"
dependencies = [
    "anthropic[bedrock,vertex]>=2.19,<3",
    "boto3>=1.45,<2",
    "fastapi>=0.166,<0.167",
    "httpx>=0.28",
    "pymongo>=4.17.1",
    "strands-agents>=1.40.0",
]

[dependency-groups]
dev = [
    "mypy>=1.13",
    "pytest>=8.3",
    "pyyaml>=6.0.3",
    "ruff>=0.15.2",
    "types-pyyaml>=6.0.12",
]

[tool.mypy]
files = ["server", "tests"]
${OVERRIDES}`;
const PACKAGE = JSON.stringify({ ...MANIFEST, dependencies: { "@anthropic-ai/sdk": "^1.19.0", zod: "^4.6.7" }, devDependencies: { "@types/node": "^24.12.0", typescript: "^7.1.2", vitest: "^5.1.2" } }, null, 2);

const faults = (pyproject = PYPROJECT, packageJson = PACKAGE): string[] => locks.lockFaults(locks.lessonDependencies(buildPlan(course())), { pyproject, packageJson });

describe("pythonRequirement", () => {
  it.each([
    ["pymongo", { name: "pymongo", extras: [], specifier: "" }],
    ["types-PyYAML", { name: "types-pyyaml", extras: [], specifier: "" }],
    ["Typing_Extensions>=4", { name: "typing-extensions", extras: [], specifier: ">=4" }],
    ["ruamel.yaml", { name: "ruamel-yaml", extras: [], specifier: "" }],
    ["a_-.b", { name: "a-b", extras: [], specifier: "" }],
    ["anthropic>=2.19,<3", { name: "anthropic", extras: [], specifier: ">=2.19,<3" }],
    ["anthropic[bedrock]>=2.19,<3", { name: "anthropic", extras: ["bedrock"], specifier: ">=2.19,<3" }],
    ["anthropic[bedrock, vertex] >= 2.19, < 3", { name: "anthropic", extras: ["bedrock", "vertex"], specifier: ">=2.19,<3" }],
    ["psycopg[binary]", { name: "psycopg", extras: ["binary"], specifier: "" }],
    ["pkg~=1.2", { name: "pkg", extras: [], specifier: "~=1.2" }],
    ["pkg!=1.2", { name: "pkg", extras: [], specifier: "!=1.2" }],
    ["pkg==1.2.3", { name: "pkg", extras: [], specifier: "==1.2.3" }],
  ])("reads %s", (spec, expected) => {
    expect(locks.pythonRequirement(spec)).toEqual(expected);
  });
});

describe("npmName", () => {
  it.each([
    ["zod@^4", "zod"],
    ["rxjs", "rxjs"],
    ["@types/node@24", "@types/node"],
    ["@nestjs/common@^12", "@nestjs/common"],
    ["@types/express", "@types/express"],
    ["@anthropic-ai/claude-agent-sdk@^0.3", "@anthropic-ai/claude-agent-sdk"],
  ])("reads the name of %s", (spec, name) => {
    expect(locks.npmName(spec)).toBe(name);
  });
});

describe("tomlStrings", () => {
  it("reads an array on 1 line and an array over many lines", () => {
    expect(locks.tomlStrings(SETUP, "project", "dependencies")).toEqual(["fastapi>=0.166,<0.167", "httpx>=0.28"]);
    expect(locks.tomlStrings(PYPROJECT, "dependency-groups", "dev")).toEqual(["mypy>=1.13", "pytest>=8.3", "pyyaml>=6.0.3", "ruff>=0.15.2", "types-pyyaml>=6.0.12"]);
  });

  it("keeps a bracket that sits inside a string", () => {
    expect(locks.tomlStrings(PYPROJECT, "project", "dependencies")?.[0]).toBe("anthropic[bedrock,vertex]>=2.19,<3");
  });

  it("reads a key only in its own table", () => {
    expect(locks.tomlStrings(SETUP, "tool.mypy", "files")).toEqual(["server", "tests"]);
    expect(locks.tomlStrings(SETUP, "project", "dev")).toBeNull();
    expect(locks.tomlStrings(SETUP, "project", "files")).toBeNull();
  });

  it("finds nothing for a missing table, a missing key or an array that never closes", () => {
    expect(locks.tomlStrings(SETUP, "tool.ruff", "select")).toBeNull();
    expect(locks.tomlStrings('[project]\ndependencies = ["a", "b"', "project", "dependencies")).toBeNull();
    expect(locks.tomlStrings("[project]\ndependencies = []\n", "project", "dependencies")).toEqual([]);
  });
});

describe("lessonDependencies", () => {
  const found = locks.lessonDependencies(buildPlan(course()));

  it("merges the first project file with every uv add line: extras add up, and the last clause a lesson wrote stands", () => {
    expect([...found.python.main]).toEqual([
      ["fastapi", { extras: [], specifier: ">=0.166,<0.167" }],
      ["httpx", { extras: [], specifier: ">=0.28" }],
      ["pymongo", { extras: [], specifier: "" }],
      ["anthropic", { extras: ["bedrock", "vertex"], specifier: ">=2.19,<3" }],
      ["boto3", { extras: [], specifier: ">=1.45,<2" }],
      ["strands-agents", { extras: [], specifier: "" }],
    ]);
  });

  it("keeps the dev group apart, and counts a package added twice once", () => {
    expect([...found.python.dev.keys()]).toEqual(["mypy", "pytest", "ruff", "pyyaml", "types-pyyaml"]);
  });

  it("holds the text a lesson adds at the end of pyproject.toml", () => {
    expect(found.python.appended).toEqual([OVERRIDES]);
  });

  it("splits npm names into the 2 groups, sorted, and keeps the lesson's own package.json", () => {
    expect(found.typescript.dependencies).toEqual(["@anthropic-ai/sdk", "zod"]);
    expect(found.typescript.devDependencies).toEqual(["@types/node", "typescript", "vitest"]);
    expect(found.typescript.manifest).toEqual(MANIFEST);
  });

  it("stops when the lessons never write the 2 project files", () => {
    expect(() => locks.lessonDependencies(buildPlan(tinyCourse([{ repo: "rookery", lessons: [{ id: "a", steps: [{ items: ["$ uv add x"] }] }] }])))).toThrow(/never write pyproject\.toml or package\.json/);
  });
});

describe("lockFaults", () => {
  it("finds no fault in the files uv and npm leave after the lessons' lines", () => {
    expect(faults()).toEqual([]);
  });

  it.each([
    ["a package no lesson installs", PYPROJECT.replace('"httpx>=0.28",', '"httpx>=0.28",\n    "leftpad>=1",'), /dependencies lists leftpad, and no lesson installs it/],
    ["a missing package", PYPROJECT.replace('    "pymongo>=4.17.1",\n', ""), /dependencies lacks pymongo, which a lesson installs/],
    ["a package moved to the dev group", PYPROJECT.replace('    "pymongo>=4.17.1",\n', "").replace('"mypy>=1.13",', '"mypy>=1.13",\n    "pymongo>=4.17.1",'), /the dev group lists pymongo/],
    ["a missing extra", PYPROJECT.replace("anthropic[bedrock,vertex]", "anthropic[bedrock]"), /anthropic has the extras \[bedrock\], and the lessons ask for \[bedrock,vertex\]/],
    ["an added extra", PYPROJECT.replace('"boto3>=1.45,<2"', '"boto3[crt]>=1.45,<2"'), /boto3 has the extras \[crt\], and the lessons ask for \[\]/],
    ["another version clause than the lesson wrote", PYPROJECT.replace("anthropic[bedrock,vertex]>=2.19,<3", "anthropic[bedrock,vertex]>=2.19"), /anthropic is pinned as ">=2\.19", and the lessons write ">=2\.19,<3"/],
    ["a loosened clause from the first project file", PYPROJECT.replace("fastapi>=0.166,<0.167", "fastapi>=0.166"), /fastapi is pinned as ">=0\.166"/],
    ["a missing dev package", PYPROJECT.replace('    "ruff>=0.15.2",\n', ""), /the dev group lacks ruff/],
    ["the block a lesson adds at the end left out", PYPROJECT.replace(OVERRIDES, ""), /the block a lesson adds at the end isn't there/],
    ["an option added to a tool's table", PYPROJECT.replace("[tool.mypy]", '[tool.mypy]\nplugins = ["evil"]'), /something besides the 2 dependency lists differs/],
    ["a package source that no lesson wrote", `${PYPROJECT}\n[tool.uv.sources]\nhttpx = { git = "https://example.com/httpx" }\n`, /something besides the 2 dependency lists differs/],
    ["a list that can't be read", PYPROJECT.replace("[dependency-groups]", "[groups]"), /the dev group list can't be read/],
  ])("finds %s in pyproject.toml", (_name, pyproject, message) => {
    expect(faults(pyproject).join("\n")).toMatch(message);
  });

  it("lets uv choose the clause for a package a lesson added by bare name", () => {
    expect(faults(PYPROJECT.replace("pymongo>=4.17.1", "pymongo>=5"))).toEqual([]);
  });

  it.each([
    ["a changed script", { scripts: { ...MANIFEST.scripts, test: "true" } }, /"scripts" differs from the lesson's file/],
    ["a key the lesson's file doesn't have", { overrides: { zod: "3.0.0" } }, /"overrides" differs from the lesson's file/],
    ["another module type", { type: "commonjs" }, /"type" differs from the lesson's file/],
    ["an older major version than the lesson asks for", { dependencies: { "@anthropic-ai/sdk": "^1.19.0", zod: "^3.0.0" } }, /zod has the range "\^3\.0\.0", and the lessons ask for "\^4"/],
    ["a version older than the lesson's range", { dependencies: { "@anthropic-ai/sdk": "^1.18.9", zod: "^4.6.7" } }, /@anthropic-ai\/sdk has the range/],
    ["a range that isn't the form npm writes", { dependencies: { "@anthropic-ai/sdk": "^1.19.0", zod: "https://example.com/zod.tgz" } }, /zod has the range "https:/],
    ["changed engines", { engines: { node: ">=18" } }, /"engines" differs/],
    ["a package no lesson installs", { dependencies: { "@anthropic-ai/sdk": "^1.19.0", zod: "^4.6.7", leftpad: "1" } }, /"dependencies" lists \[@anthropic-ai\/sdk, leftpad, zod\], and the lessons install \[@anthropic-ai\/sdk, zod\]/],
    ["a missing dev package", { devDependencies: { typescript: "^7.1.2", vitest: "^5.1.2" } }, /"devDependencies" lists \[typescript, vitest\]/],
    ["no dependencies at all", { dependencies: undefined }, /"dependencies" lists \[\]/],
  ])("finds %s in package.json", (_name, change, message) => {
    expect(faults(PYPROJECT, JSON.stringify({ ...(JSON.parse(PACKAGE) as object), ...change })).join("\n")).toMatch(message);
  });

  it("takes a newer version inside the lesson's range", () => {
    const newer = { dependencies: { "@anthropic-ai/sdk": "^1.25.0", zod: "^4.0.0" }, devDependencies: { "@types/node": "^24.0.0", typescript: "^7.0.0", vitest: "^5.0.0" } };
    expect(faults(PYPROJECT, JSON.stringify({ ...(JSON.parse(PACKAGE) as object), ...newer }))).toEqual([]);
  });

  it("says so when package.json isn't JSON", () => {
    expect(faults(PYPROJECT, "{")).toEqual(["package.json: not JSON"]);
  });
});

describe("applyLocks and writeLocks", () => {
  /** A fake repo root with the 4 committed files. */
  function rootWith(files: Record<string, string>): string {
    const root = tempFolder();
    for (const file of locks.LOCK_FILES) {
      const path = locks.lockPath(root, file);
      mkdirSync(join(path, ".."), { recursive: true });
      const text = files[file.name];
      if (text !== undefined) writeFileSync(path, text);
    }
    return root;
  }
  const NPM_LOCK = '{"lockfileVersion":3,"packages":{"":{}}}\n';
  const ALL = { "pyproject.toml": PYPROJECT, "uv.lock": "version = 1\n", "package.json": PACKAGE, "package-lock.json": NPM_LOCK };

  it("keeps the files under neutral names, so a scanner doesn't read them as this site's own", () => {
    expect(locks.LOCK_FILES.map((file) => locks.lockPath("/repo", file))).toEqual([
      "/repo/rebuild/locks/rookery/pyproject.toml.txt",
      "/repo/rebuild/locks/rookery/uv.lock.txt",
      "/repo/rebuild/locks/rookery-ts/package.json.txt",
      "/repo/rebuild/locks/rookery-ts/package-lock.json.txt",
    ]);
  });

  it("copies the 4 files into the workspace under their real names, over the replayed files", () => {
    const workspace = tempWorkspace();
    writeFileSync(join(workspace.repo("rookery"), "pyproject.toml"), SETUP);
    locks.applyLocks(rootWith(ALL), buildPlan(course()), workspace);
    expect(readFileSync(join(workspace.repo("rookery"), "pyproject.toml"), "utf8")).toBe(PYPROJECT);
    expect(readFileSync(join(workspace.repo("rookery"), "uv.lock"), "utf8")).toBe("version = 1\n");
    expect(readFileSync(join(workspace.repo("rookery-ts"), "package.json"), "utf8")).toBe(PACKAGE);
    expect(readFileSync(join(workspace.repo("rookery-ts"), "package-lock.json"), "utf8")).toBe(NPM_LOCK);
  });

  it("stops with exit code 2 when a lock file is missing, and says how to make them", () => {
    const rest = Object.fromEntries(Object.entries(ALL).filter(([name]) => name !== "uv.lock"));
    expect(() => locks.applyLocks(rootWith(rest), buildPlan(course()), tempWorkspace())).toThrow(expect.objectContaining({ exitCode: 2, message: expect.stringMatching(/rebuild\/locks\/rookery\/uv\.lock\.txt is missing.*--write-locks/) as unknown }) as Error);
  });

  it("stops with exit code 2 and every fault when the files don't fit the lessons, and copies nothing", () => {
    const workspace = tempWorkspace();
    const root = rootWith({ ...ALL, "pyproject.toml": PYPROJECT.replace('    "pymongo>=4.17.1",\n', ""), "package.json": PACKAGE.replace('"zod": "^4.6.7"', '"zod": "^4.6.7", "leftpad": "1"') });
    expect(() => locks.applyLocks(root, buildPlan(course()), workspace)).toThrow(/the committed lock files can't be used:\n {2}pyproject\.toml: dependencies lacks pymongo.*\n {2}package\.json: "dependencies" lists/);
    expect(existsSync(join(workspace.repo("rookery"), "uv.lock"))).toBe(false);
  });

  it("stops with exit code 2 when a lock fetches from somewhere other than a public registry, and copies nothing", () => {
    const workspace = tempWorkspace();
    const root = rootWith({ ...ALL, "uv.lock": '[[package]]\nname = "httpx"\nsource = { git = "https://example.com/httpx.git" }\n', "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": {}, "node_modules/zod": { resolved: "https://example.com/zod.tgz", integrity: "sha512-abc" } } }) });
    expect(() => locks.applyLocks(root, buildPlan(course()), workspace)).toThrow(expect.objectContaining({ exitCode: 2, message: expect.stringMatching(/can't be used:\n {2}uv\.lock line 3: a package that isn't from pypi\.org.*\n {2}package-lock\.json: node_modules\/zod isn't from registry\.npmjs\.org/) as unknown }) as Error);
    expect(existsSync(join(workspace.repo("rookery"), "pyproject.toml"))).toBe(false);
  });

  it("writes the 4 files of a run back under the neutral names", () => {
    const workspace = tempWorkspace();
    const root = tempFolder();
    for (const file of locks.LOCK_FILES) writeFileSync(join(workspace.repo(file.repo), file.name), `${file.repo}/${file.name}`);
    locks.writeLocks(root, workspace);
    expect(locks.LOCK_FILES.map((file) => readFileSync(locks.lockPath(root, file), "utf8"))).toEqual(["rookery/pyproject.toml", "rookery/uv.lock", "rookery-ts/package.json", "rookery-ts/package-lock.json"]);
  });
});
