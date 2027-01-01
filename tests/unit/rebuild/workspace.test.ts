import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

interface Workspace { readonly root: string; readonly home: string; repo(name: string): string; remove(): void }

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface WorkspaceModule {
  readonly REPOS: readonly string[];
  confine(root: string, relative: string): string;
  createWorkspace(base?: string): Workspace;
  writeFile(workspace: Workspace, repo: string, path: string, code: string, append: boolean): void;
  makeFolder(workspace: Workspace, repo: string, path: string): void;
  touchFile(workspace: Workspace, repo: string, path: string): void;
  copyFolder(workspace: Workspace, fromRepo: string, path: string, toRepo: string): void;
  appendLine(workspace: Workspace, repo: string, file: string, text: string): void;
}

// Loaded by URL because the project does not type-check JavaScript files.
const ws = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/workspace.mjs", import.meta.url).href)) as WorkspaceModule;

const made: string[] = [];
afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function temp(): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "rebuild-workspace-")));
  made.push(folder);
  return folder;
}

function workspace(): Workspace {
  const created = ws.createWorkspace(temp());
  made.push(created.root, created.home);
  return created;
}

const read = (space: Workspace, repo: string, path: string): string => readFileSync(join(space.repo(repo), path), "utf8");
const refused = expect.objectContaining({ name: "RebuildError", exitCode: 2 }) as Error;

describe("confine", () => {
  it("gives the absolute path of a plain relative path, and the root for the empty path", () => {
    const root = temp();
    expect(ws.confine(root, "server/model/types.py")).toBe(join(root, "server/model/types.py"));
    expect(ws.confine(root, ".claude/settings.json")).toBe(join(root, ".claude/settings.json"));
    expect(ws.confine(root, "")).toBe(root);
  });

  it.each([
    ["a .. part", "../outside.py"],
    ["a .. part in the middle", "server/../../outside.py"],
    ["a .. part that would stay inside", "server/../a.py"],
    ["a lone ..", ".."],
    ["a leading slash", "/etc/passwd"],
    ["a home path", "~/.bashrc"],
    ["a backslash", "server\\..\\x"],
    ["a NUL", "a\0b"],
  ])("refuses %s", (_name, path) => {
    expect(() => ws.confine(temp(), path)).toThrow(refused);
  });

  it("refuses a path that isn't text", () => {
    expect(() => ws.confine(temp(), undefined as unknown as string)).toThrow(refused);
  });

  it("refuses a path that escapes the workspace through a linked folder", () => {
    const root = temp();
    const outside = temp();
    symlinkSync(outside, join(root, "link"));
    expect(() => ws.confine(root, "link/file.py")).toThrow(/leaves the workspace through a link/);
    expect(() => ws.confine(root, "link/deeper/file.py")).toThrow(refused);
  });

  it("refuses a path that is itself a link, even a link to a file inside", () => {
    const root = temp();
    writeFileSync(join(root, "real.py"), "x");
    symlinkSync(join(root, "real.py"), join(root, "alias.py"));
    symlinkSync(join(temp(), "missing"), join(root, "dangling"));
    expect(() => ws.confine(root, "alias.py")).toThrow(/is a link/);
    expect(() => ws.confine(root, "dangling")).toThrow(/is a link/);
  });

  it("refuses a path that runs through a broken link", () => {
    const root = temp();
    symlinkSync(join(root, "nowhere"), join(root, "broken"));
    expect(() => ws.confine(root, "broken/file.py")).toThrow(/broken link/);
  });

  it("follows a linked folder that stays inside", () => {
    const root = temp();
    mkdirSync(join(root, "real"));
    symlinkSync(join(root, "real"), join(root, "alias"));
    expect(ws.confine(root, "alias/file.py")).toBe(join(root, "alias/file.py"));
  });
});

describe("createWorkspace", () => {
  it("makes a fresh folder with the 2 repos, and a second folder to be the home of child processes", () => {
    const base = temp();
    const space = ws.createWorkspace(base);
    expect(readdirSync(space.root).sort()).toEqual(["rookery", "rookery-ts"]);
    expect(space.repo("rookery")).toBe(join(space.root, "rookery"));
    expect(space.home).not.toBe(space.root);
    expect(space.root.startsWith(`${base}/fsad-rebuild-`)).toBe(true);
    expect(readdirSync(space.home)).toEqual([]);
    expect(() => space.repo("other")).toThrow(refused);
  });

  it("uses the system temp folder by default, which is outside every repo", () => {
    const space = workspace();
    const again = ws.createWorkspace();
    made.push(again.root, again.home);
    expect(again.root.startsWith(realpathSync(tmpdir()))).toBe(true);
    expect(again.root).not.toBe(space.root);
  });

  it("refuses a temp folder inside a git repo, at any depth", () => {
    const base = temp();
    mkdirSync(join(base, ".git"));
    mkdirSync(join(base, "a", "b"), { recursive: true });
    expect(() => ws.createWorkspace(join(base, "a", "b"))).toThrow(/inside the repo at .*The rebuild only runs outside every repo/);
    expect(() => ws.createWorkspace(process.cwd())).toThrow(refused);
    expect(readdirSync(join(base, "a", "b"))).toEqual([]);
  });

  it("removes both folders, also when a tool left a folder that can't be written to", () => {
    const space = ws.createWorkspace(temp());
    mkdirSync(join(space.home, "locked", "inner"), { recursive: true });
    writeFileSync(join(space.home, "locked", "inner", "file"), "x");
    chmodSync(join(space.home, "locked", "inner"), 0o500);
    chmodSync(join(space.home, "locked"), 0o500);
    space.remove();
    expect(existsSync(space.root)).toBe(false);
    expect(existsSync(space.home)).toBe(false);
  });
});

describe("writeFile", () => {
  it("adds a final newline when the code has none, and adds none when it has one", () => {
    const space = workspace();
    ws.writeFile(space, "rookery", "a.py", "x = 1", false);
    ws.writeFile(space, "rookery", "b.py", "x = 1\n", false);
    expect(read(space, "rookery", "a.py")).toBe("x = 1\n");
    expect(read(space, "rookery", "b.py")).toBe("x = 1\n");
  });

  it("makes the parent folders", () => {
    const space = workspace();
    ws.writeFile(space, "rookery-ts", "src/model/types.ts", "export {};", false);
    expect(read(space, "rookery-ts", "src/model/types.ts")).toBe("export {};\n");
  });

  it("lets the last write of a path stand", () => {
    const space = workspace();
    for (const version of ["one", "two", "three"]) ws.writeFile(space, "rookery", "server/model/factory.py", version, false);
    expect(read(space, "rookery", "server/model/factory.py")).toBe("three\n");
  });

  it("keeps the same path in the 2 repos apart", () => {
    const space = workspace();
    ws.writeFile(space, "rookery", "Dockerfile", "python", false);
    ws.writeFile(space, "rookery-ts", "Dockerfile", "node", false);
    expect([read(space, "rookery", "Dockerfile"), read(space, "rookery-ts", "Dockerfile")]).toEqual(["python\n", "node\n"]);
  });

  it("appends to the end of a file, after giving that file a final newline", () => {
    const space = workspace();
    writeFileSync(join(space.repo("rookery"), "pyproject.toml"), "[project]\nname = \"rookery\"");
    ws.writeFile(space, "rookery", "pyproject.toml", "[[tool.mypy.overrides]]\nignore_missing_imports = true\n", true);
    expect(read(space, "rookery", "pyproject.toml")).toBe('[project]\nname = "rookery"\n[[tool.mypy.overrides]]\nignore_missing_imports = true\n');
    ws.writeFile(space, "rookery", "pyproject.toml", "# end", true);
    expect(read(space, "rookery", "pyproject.toml").endsWith("ignore_missing_imports = true\n# end\n")).toBe(true);
  });

  it("refuses an append to a file that isn't there, and a file with no path", () => {
    const space = workspace();
    expect(() => ws.writeFile(space, "rookery", "pyproject.toml", "x", true)).toThrow(/an append to a file no lesson wrote yet: rookery\/pyproject\.toml/);
    expect(() => ws.writeFile(space, "rookery", "", "x", false)).toThrow(refused);
  });

  it.each(["../escape.py", "/tmp/escape.py", "a/../../escape.py", "~/escape.py"])("refuses the content path %s and writes nothing", (path) => {
    const space = workspace();
    expect(() => ws.writeFile(space, "rookery", path, "x", false)).toThrow(refused);
    expect(readdirSync(space.repo("rookery"))).toEqual([]);
    expect(readdirSync(space.root).sort()).toEqual(["rookery", "rookery-ts"]);
  });

  it("refuses to write through a link that an installed package left in the tree", () => {
    const space = workspace();
    const outside = temp();
    writeFileSync(join(outside, "python"), "the real interpreter");
    mkdirSync(join(space.repo("rookery"), ".venv", "bin"), { recursive: true });
    symlinkSync(join(outside, "python"), join(space.repo("rookery"), ".venv", "bin", "python"));
    symlinkSync(outside, join(space.repo("rookery"), ".venv", "lib"));
    expect(() => ws.writeFile(space, "rookery", ".venv/bin/python", "evil", false)).toThrow(refused);
    expect(() => ws.writeFile(space, "rookery", ".venv/lib/evil.py", "evil", false)).toThrow(refused);
    expect(readFileSync(join(outside, "python"), "utf8")).toBe("the real interpreter");
    expect(readdirSync(outside)).toEqual(["python"]);
  });

  it("refuses a repo the workspace doesn't have", () => {
    expect(() => ws.writeFile(workspace(), "elsewhere", "a.py", "x", false)).toThrow(refused);
  });
});

describe("makeFolder and touchFile", () => {
  it("makes a folder with its parents, and is fine with one that exists", () => {
    const space = workspace();
    ws.makeFolder(space, "rookery", "server/model");
    ws.makeFolder(space, "rookery", "server/model");
    ws.makeFolder(space, "rookery", "");
    expect(readdirSync(join(space.repo("rookery"), "server"))).toEqual(["model"]);
  });

  it("creates an empty file, and never changes a file that exists", () => {
    const space = workspace();
    ws.makeFolder(space, "rookery", "server");
    ws.touchFile(space, "rookery", "server/__init__.py");
    expect(read(space, "rookery", "server/__init__.py")).toBe("");
    writeFileSync(join(space.repo("rookery"), "server/__init__.py"), "kept");
    ws.touchFile(space, "rookery", "server/__init__.py");
    expect(read(space, "rookery", "server/__init__.py")).toBe("kept");
  });

  it("stops on a touch in a folder no lesson made, as the shell would", () => {
    expect(() => ws.touchFile(workspace(), "rookery", "server/__init__.py")).toThrow(/touch on a file whose folder no lesson made/);
  });

  it("refuses paths that leave the workspace", () => {
    const space = workspace();
    expect(() => ws.makeFolder(space, "rookery", "../x")).toThrow(refused);
    expect(() => ws.touchFile(space, "rookery", "/tmp/x")).toThrow(refused);
  });
});

describe("copyFolder", () => {
  it("copies a folder of the Python repo into the root of the TypeScript repo", () => {
    const space = workspace();
    for (const name of ["cases.json", "hard.json", "sub/meaning.json"]) ws.writeFile(space, "rookery", `evals/${name}`, `{"name":"${name}"}`, false);
    ws.copyFolder(space, "rookery", "evals", "rookery-ts");
    expect(readdirSync(join(space.repo("rookery-ts"), "evals")).sort()).toEqual(["cases.json", "hard.json", "sub"]);
    expect(read(space, "rookery-ts", "evals/sub/meaning.json")).toBe(read(space, "rookery", "evals/sub/meaning.json"));
  });

  it("leaves links out of the copy", () => {
    const space = workspace();
    ws.writeFile(space, "rookery", "evals/cases.json", "{}", false);
    symlinkSync("/etc/hostname", join(space.repo("rookery"), "evals", "link.json"));
    ws.copyFolder(space, "rookery", "evals", "rookery-ts");
    expect(readdirSync(join(space.repo("rookery-ts"), "evals"))).toEqual(["cases.json"]);
  });

  it("refuses to write through a link that sits inside the destination, and copies nothing", () => {
    const space = workspace();
    const outside = temp();
    ws.writeFile(space, "rookery", "evals/a.json", "{}", false);
    ws.writeFile(space, "rookery", "evals/sub/planted.txt", "x", false);
    mkdirSync(join(space.repo("rookery-ts"), "evals"));
    symlinkSync(outside, join(space.repo("rookery-ts"), "evals", "sub"));
    expect(() => ws.copyFolder(space, "rookery", "evals", "rookery-ts")).toThrow(refused);
    expect(readdirSync(outside)).toEqual([]);
    expect(readdirSync(join(space.repo("rookery-ts"), "evals"))).toEqual(["sub"]);
  });

  it("stops when the folder isn't there, is a file, or is the repo itself", () => {
    const space = workspace();
    ws.writeFile(space, "rookery", "notes.txt", "x", false);
    expect(() => ws.copyFolder(space, "rookery", "evals", "rookery-ts")).toThrow(/isn't a folder the lessons made: rookery\/evals/);
    expect(() => ws.copyFolder(space, "rookery", "notes.txt", "rookery-ts")).toThrow(refused);
    expect(() => ws.copyFolder(space, "rookery", "", "rookery-ts")).toThrow(refused);
    expect(() => ws.copyFolder(space, "rookery", "../rookery-ts", "rookery-ts")).toThrow(refused);
  });
});

describe("appendLine", () => {
  it("adds the text and a newline to the end of a file, and makes the file when it's absent", () => {
    const space = workspace();
    ws.writeFile(space, "rookery", ".gitignore", "__pycache__/\n.venv/", false);
    ws.appendLine(space, "rookery", ".gitignore", "results/");
    expect(read(space, "rookery", ".gitignore")).toBe("__pycache__/\n.venv/\nresults/\n");
    ws.appendLine(space, "rookery-ts", ".gitignore", "dist/");
    expect(read(space, "rookery-ts", ".gitignore")).toBe("dist/\n");
  });

  it("refuses a path that leaves the workspace, and an empty file name", () => {
    const space = workspace();
    expect(() => ws.appendLine(space, "rookery", "../.gitignore", "x")).toThrow(refused);
    expect(() => ws.appendLine(space, "rookery", "", "x")).toThrow(refused);
  });
});
