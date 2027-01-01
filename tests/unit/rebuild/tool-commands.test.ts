import { afterEach, describe, expect, it } from "vitest";
import { cleanUp, exited, fakeCommands, killed, ok, shown, tempWorkspace, TOOLS } from "./support/fakes";

afterEach(cleanUp);

describe("toolCommands", () => {
  it("runs each program with a fixed argument list, in the right repo, with the short environment", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace);
    await commands.uvSync(false);
    await commands.uvSync(true);
    await commands.uvAdd(false, ["anthropic[bedrock]>=2.19,<3"]);
    await commands.uvAdd(true, ["pyyaml", "types-PyYAML"]);
    await commands.npmInstall(false, ["zod@^4"]);
    await commands.npmInstall(true, ["typescript@^7", "@types/node@24"]);
    await commands.npmCi();
    await commands.pytest(null);
    await commands.pytest("tests/test_l1_fit.py");
    await commands.npmCheck();
    await commands.npmTest();
    const python = workspace.repo("rookery");
    const typescript = workspace.repo("rookery-ts");
    expect(calls.map((call) => [shown(call), call.cwd, call.timeoutMs])).toEqual([
      ["uv sync", python, 300_000],
      ["uv sync --locked", python, 300_000],
      ["uv add anthropic[bedrock]>=2.19,<3", python, 300_000],
      ["uv add --dev pyyaml types-PyYAML", python, 300_000],
      ["npm install --ignore-scripts zod@^4", typescript, 300_000],
      ["npm install --ignore-scripts -D typescript@^7 @types/node@24", typescript, 300_000],
      ["npm ci --ignore-scripts", typescript, 300_000],
      ["uv run pytest -q", python, 480_000],
      ["uv run pytest tests/test_l1_fit.py -q", python, 480_000],
      ["npm run check", typescript, 180_000],
      ["npm test", typescript, 480_000],
    ]);
    expect(calls.every((call) => call.env === TOOLS.env)).toBe(true);
    expect(calls.map((call) => call.file)).toEqual([...Array<string>(4).fill(TOOLS.uv), ...Array<string>(3).fill(TOOLS.npm), TOOLS.uv, TOOLS.uv, TOOLS.npm, TOOLS.npm]);
  });

  it("never lets a lesson package run a script of its own while it installs", async () => {
    const { commands, calls, logged } = fakeCommands(tempWorkspace());
    await commands.npmInstall(false, ["zod@^4"]);
    await commands.npmInstall(true, ["vitest@^5"]);
    await commands.npmCi();
    expect(calls.map((call) => call.args)).toEqual([["install", "--ignore-scripts", "zod@^4"], ["install", "--ignore-scripts", "-D", "vitest@^5"], ["ci", "--ignore-scripts"]]);
    expect(logged).toEqual(["ran    npm install --ignore-scripts zod@^4 (exit 0, 1.5 s)", "ran    npm install --ignore-scripts -D vitest@^5 (exit 0, 1.5 s)", "ran    npm ci --ignore-scripts (exit 0, 1.5 s)"]);
  });

  it("compiles Bicep with the pinned binary, 1 minute and the 1 extra setting it needs", async () => {
    const workspace = tempWorkspace();
    const { commands, calls } = fakeCommands(workspace);
    await commands.bicepBuild("rookery", "infra/azure/main.bicep", "infra/azure/main.json");
    expect(calls).toEqual([
      { file: TOOLS.bicep, args: ["build", "infra/azure/main.bicep", "--outfile", "infra/azure/main.json"], cwd: workspace.repo("rookery"), env: { ...TOOLS.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1" }, timeoutMs: 60_000 },
    ]);
  });

  it("refuses a Bicep path that leaves the repo, and starts nothing", async () => {
    const { commands, calls } = fakeCommands(tempWorkspace());
    expect(() => commands.bicepBuild("rookery", "../main.bicep", "main.json")).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
    expect(() => commands.bicepBuild("rookery", "main.bicep", "/tmp/main.json")).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
    expect(calls).toEqual([]);
  });

  it("logs each program it ran, with its exit code and its time", async () => {
    const { commands, logged } = fakeCommands(tempWorkspace(), (_call, line) => (line === "npm test" ? exited(1) : undefined));
    await commands.uvAdd(false, ["pymongo"]);
    await commands.npmTest();
    expect(logged).toEqual(["ran    uv add pymongo (exit 0, 1.5 s)", "ran    npm test (exit 1, 1.5 s)"]);
  });

  it.each([
    ["uv add", (commands: ReturnType<typeof fakeCommands>["commands"]) => commands.uvAdd(false, ["nope"])],
    ["uv sync", (commands: ReturnType<typeof fakeCommands>["commands"]) => commands.uvSync(true)],
    ["npm install", (commands: ReturnType<typeof fakeCommands>["commands"]) => commands.npmInstall(false, ["nope"])],
    ["npm ci", (commands: ReturnType<typeof fakeCommands>["commands"]) => commands.npmCi()],
    ["bicep build", (commands: ReturnType<typeof fakeCommands>["commands"]) => commands.bicepBuild("rookery", "a.bicep", "a.json")],
  ])("stops the run with exit code 2 and the tool's output when %s fails", async (name, call) => {
    const { commands } = fakeCommands(tempWorkspace(), () => exited(1, "resolving", "error: no such package"));
    await expect(call(commands)).rejects.toMatchObject({ exitCode: 2, message: expect.stringMatching(new RegExp(`^"${name}.*" failed \\(exit code 1\\):\\nresolving\\nerror: no such package$`)) as unknown });
  });

  it("returns a test run's result whatever its exit code, for the caller to compare", async () => {
    const { commands } = fakeCommands(tempWorkspace(), () => exited(1, "1 failed, 3 passed in 0.1s"));
    await expect(commands.pytest(null)).resolves.toMatchObject({ code: 1, stdout: "1 failed, 3 passed in 0.1s", label: "uv run pytest -q" });
    await expect(commands.npmCheck()).resolves.toMatchObject({ code: 1, label: "npm run check" });
    await expect(commands.npmTest()).resolves.toMatchObject({ code: 1, label: "npm test" });
  });

  it("stops the run with exit code 2 when any program passes its time limit, a test run included", async () => {
    const { commands } = fakeCommands(tempWorkspace(), () => killed);
    await expect(commands.pytest("tests/test_a.py")).rejects.toMatchObject({ exitCode: 2, message: '"uv run pytest tests/test_a.py -q" passed its time limit of 480 s and was killed' });
    await expect(commands.npmCi()).rejects.toMatchObject({ exitCode: 2, message: '"npm ci --ignore-scripts" passed its time limit of 300 s and was killed' });
  });

  it("says why when a program never started", async () => {
    const { commands } = fakeCommands(tempWorkspace(), () => ({ ...ok(), code: null, failure: "spawn /fake/tools/uv/uv ENOENT" }));
    await expect(commands.uvSync(false)).rejects.toThrow(/"uv sync" failed \(spawn \/fake\/tools\/uv\/uv ENOENT\)/);
  });

  it("keeps the last 40 lines of a tool's output", () => {
    const { commands } = fakeCommands(tempWorkspace());
    const long = Array.from({ length: 100 }, (_unused, index) => `line ${index + 1}`).join("\n");
    const tail = commands.tail({ ...ok(long), stderr: "the end" }).split("\n");
    expect(tail).toHaveLength(40);
    expect(tail.at(-1)).toBe("the end");
    expect(tail[0]).toBe("line 62");
  });
});
