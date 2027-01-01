import { describe, expect, it } from "vitest";

interface Word { readonly text: string; readonly raw: string; readonly quoted: "none" | "all" | "part"; readonly hit: boolean }
type Part = { readonly kind: "part"; readonly text: string; readonly words: readonly Word[] } | { readonly kind: "quoted"; readonly text: string; readonly lines: number };
interface Matched { readonly kind: string; readonly [key: string]: unknown }

/** The scripts' exports. They are plain JavaScript, so their shape is written down here. */
interface ReadLines { readParts(code: string): Part[] }
interface Commands { matchPart(words: readonly Word[]): Matched }

// Loaded by URL because the project does not type-check JavaScript files.
const reader = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/read-lines.mjs", import.meta.url).href)) as ReadLines;
const commands = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/commands.mjs", import.meta.url).href)) as Commands;

/** Match 1 line that holds 1 part. */
function match(line: string): Matched {
  const parts = reader.readParts(line);
  const [part] = parts;
  if (parts.length !== 1 || part?.kind !== "part") throw new Error(`not exactly 1 command part: ${line}`);
  return commands.matchPart(part.words);
}

const SKIP = { kind: "skip", reason: "not on the allowlist" };

describe("cd", () => {
  it("sets the current repo for the 2 repo folders", () => {
    expect(match("cd ~/dev/rookery")).toEqual({ kind: "cd-repo", repo: "rookery" });
    expect(match("cd ~/dev/rookery-ts")).toEqual({ kind: "cd-repo", repo: "rookery-ts" });
  });

  it("reads any other folder as the start of a span to skip, and .. as its end", () => {
    expect(match("cd web")).toEqual({ kind: "cd-other", target: "web" });
    expect(match("cd ~/dev/rookery/web")).toEqual({ kind: "cd-other", target: "~/dev/rookery/web" });
    expect(match("cd ..")).toEqual({ kind: "cd-up" });
  });

  it.each(["cd", "cd a b", "cd $HOME", "cd `pwd`"])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow();
  });
});

describe("mkdir -p", () => {
  it("makes folders in the current repo", () => {
    expect(match("mkdir -p server/model tests")).toEqual({ kind: "mkdir", places: [{ repo: null, path: "server/model" }, { repo: null, path: "tests" }] });
    expect(match("mkdir -p .claude/hooks .claude/skills/eval-gate")).toMatchObject({ places: [{ path: ".claude/hooks" }, { path: ".claude/skills/eval-gate" }] });
  });

  it("maps the 2 home paths to the repo roots", () => {
    expect(match("mkdir -p ~/dev/rookery")).toEqual({ kind: "mkdir", places: [{ repo: "rookery", path: "" }] });
    expect(match("mkdir -p ~/dev/rookery-ts/src/model/")).toEqual({ kind: "mkdir", places: [{ repo: "rookery-ts", path: "src/model" }] });
  });

  it("expands 1 brace group per word", () => {
    expect(match("mkdir -p ~/dev/rookery-ts/{src,test,scripts}")).toEqual({
      kind: "mkdir",
      places: [{ repo: "rookery-ts", path: "src" }, { repo: "rookery-ts", path: "test" }, { repo: "rookery-ts", path: "scripts" }],
    });
    expect(match("mkdir -p a/{b,c}/d e")).toMatchObject({ places: [{ path: "a/b/d" }, { path: "a/c/d" }, { path: "e" }] });
  });

  it.each([
    "mkdir -p",
    "mkdir -p ../outside",
    "mkdir -p a/../../b",
    "mkdir -p /etc/x",
    "mkdir -p ~/other",
    "mkdir -p ~/dev/rookery/../x",
    "mkdir -p ~/dev/rookery-two",
    "mkdir -p {a,b}/{c,d}",
    "mkdir -p a/{b",
    "mkdir -p a/{,..}/b",
    "mkdir -p -m 777 a",
    "mkdir -p a;rm",
    "mkdir -p $HOME/x",
    "mkdir -p a\\ b",
    "mkdir -p a*",
    'mkdir -p "a b"',
  ])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it("leaves a mkdir without -p out", () => {
    expect(match("mkdir server")).toEqual(SKIP);
  });
});

describe("touch", () => {
  it("names files in the current repo", () => {
    expect(match("touch server/data/__init__.py server/safety/__init__.py")).toEqual({ kind: "touch", places: [{ repo: null, path: "server/data/__init__.py" }, { repo: null, path: "server/safety/__init__.py" }] });
  });

  it.each(["touch", "touch ../x", "touch /tmp/x", "touch ~/dev/rookery", "touch -t 2001 x", "touch a{b,c}", "touch x > y"])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow();
  });
});

describe("cp -r", () => {
  it("copies 1 folder from the other repo", () => {
    expect(match("cp -r ../rookery/evals .")).toEqual({ kind: "copy", from: "evals" });
  });

  it.each(["cp -r ../rookery/evals", "cp -r ../rookery/evals ./x", "cp -r evals .", "cp -r ../rookery/../../etc .", "cp -r ../rookery/ .", "cp -r ../other/evals .", "cp -r /etc .", "cp -r ../rookery/evals . extra"])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow();
  });

  it("leaves a cp without -r out", () => {
    expect(match("cp a b")).toEqual(SKIP);
  });
});

describe("echo", () => {
  it("appends 1 quoted text to .gitignore", () => {
    expect(match('echo "results/" >> .gitignore')).toEqual({ kind: "echo-append", text: "results/", file: ".gitignore" });
  });

  it.each(['echo "$STATION_TOKEN"', 'echo "- $(date +%F): lesson 1 done" >> NOTES.md', 'echo "$HOME" >> .gitignore', "echo results/ >> .gitignore", 'echo "a" > .gitignore', 'echo "a" >> other.txt', 'echo "a" >> ".gitignore"', 'echo "a" "b" >> .gitignore', "echo"])("leaves out: %s", (line) => {
    expect(match(line)).toEqual(SKIP);
  });
});

describe("uv add and uv sync", () => {
  it("reads specs, quoted or bare", () => {
    expect(match("uv add pymongo")).toEqual({ kind: "uv-add", dev: false, specs: ["pymongo"] });
    expect(match('uv add "anthropic[bedrock]>=2.19,<3"')).toEqual({ kind: "uv-add", dev: false, specs: ["anthropic[bedrock]>=2.19,<3"] });
    expect(match('uv add "boto3>=1.45,<2" strands-agents bedrock-agentcore')).toEqual({ kind: "uv-add", dev: false, specs: ["boto3>=1.45,<2", "strands-agents", "bedrock-agentcore"] });
    expect(match('uv add "google-cloud-modelarmor>=0.7.5,<0.8" "pyjwt[crypto]>=2.15,<3"')).toMatchObject({ specs: ["google-cloud-modelarmor>=0.7.5,<0.8", "pyjwt[crypto]>=2.15,<3"] });
  });

  it("reads --dev as the dev group", () => {
    expect(match("uv add --dev pyyaml types-PyYAML ruff")).toEqual({ kind: "uv-add", dev: true, specs: ["pyyaml", "types-PyYAML", "ruff"] });
  });

  it("reads a bare uv sync", () => {
    expect(match("uv sync")).toEqual({ kind: "uv-sync" });
  });

  it.each([
    "uv add",
    "uv add --dev",
    "uv add anthropic>=2.19",
    "uv add --index-url https://example.com/simple requests",
    "uv add requests --dev",
    "uv add --frozen requests",
    'uv add "requests @ https://example.com/r.whl"',
    "uv add git+https://example.com/r.git",
    "uv add ./local-package",
    "uv add -r requirements.txt",
    'uv add "requests; os_name == \'nt\'"',
    'uv add "$PKG"',
    "uv add requests | tee log",
    "uv sync --locked",
    "uv sync --locked; rm -rf x",
  ])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it("leaves uv run and the rest of uv out", () => {
    // The head here is the word `sync;`, which is on no row. Nothing runs, and the skip is in the log.
    expect(match("uv sync; rm -rf x")).toEqual(SKIP);
    expect(match("uv run pytest -q")).toEqual(SKIP);
    expect(match("uv --version")).toEqual(SKIP);
    expect(match("uv pip install requests")).toEqual(SKIP);
  });
});

describe("a package spec that names a file", () => {
  it.each(["thing.zip", "requests-2.26.0.tar.gz", "evil-1.0-py3-none-any.whl", "a.tar", "a.tgz", "a.tar.bz2", "a.tar.xz", "a.tar.zst", "a.tbz", "a.txz", "a.egg", "A.ZIP"])("is refused by uv add: %s", (name) => {
    expect(() => match(`uv add ${name}`)).toThrow(`uv add with an argument that names an archive file, and only a package name is allowed: ${name}`);
    expect(() => match(`uv add --dev ${name}`)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it.each(["evil.tgz", "payload.tar", "left-pad.tar.gz", "a.zip", "a.whl"])("is refused by npm install: %s", (name) => {
    expect(() => match(`npm install ${name}`)).toThrow(`npm install with an argument that names an archive file, and only a package name is allowed: ${name}`);
    expect(() => match(`npm install -D ${name}`)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it("still takes a package whose name only holds such letters", () => {
    expect(match("uv add zipp tarsafe")).toEqual({ kind: "uv-add", dev: false, specs: ["zipp", "tarsafe"] });
    expect(match("npm install tar adm-zip@^1")).toEqual({ kind: "npm-install", dev: false, specs: ["tar", "adm-zip@^1"] });
  });
});

describe("npm install", () => {
  it("reads specs with scopes and ranges", () => {
    expect(match("npm install zod@^4")).toEqual({ kind: "npm-install", dev: false, specs: ["zod@^4"] });
    expect(match("npm install @nestjs/common@^12 @nestjs/core@^12 reflect-metadata rxjs")).toEqual({ kind: "npm-install", dev: false, specs: ["@nestjs/common@^12", "@nestjs/core@^12", "reflect-metadata", "rxjs"] });
    expect(match("npm install @anthropic-ai/claude-agent-sdk@^0.3")).toMatchObject({ specs: ["@anthropic-ai/claude-agent-sdk@^0.3"] });
  });

  it("reads -D as the dev group", () => {
    expect(match("npm install -D typescript@^7 vitest@^5 @types/node@24")).toEqual({ kind: "npm-install", dev: true, specs: ["typescript@^7", "vitest@^5", "@types/node@24"] });
  });

  it("leaves a bare npm install, and every other npm command, out", () => {
    expect(match("npm install")).toEqual(SKIP);
    expect(match("npm run check")).toEqual(SKIP);
    expect(match("npm ci")).toEqual(SKIP);
    expect(match("npm test")).toEqual(SKIP);
  });

  it.each([
    "npm install -D",
    "npm install -g zod",
    "npm install --ignore-scripts=false zod",
    "npm install zod -D",
    "npm install https://example.com/x.tgz",
    "npm install github:user/repo",
    "npm install ../local",
    "npm install file:../x",
    "npm install zod@latest",
    "npm install Zod",
  ])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow(expect.objectContaining({ exitCode: 2 }) as Error);
  });
});

describe("az bicep build", () => {
  it("reads the file to compile and the file to write", () => {
    expect(match("az bicep build --file infra/azure/main.bicep --outfile infra/azure/main.json")).toEqual({ kind: "bicep-build", file: "infra/azure/main.bicep", outfile: "infra/azure/main.json" });
  });

  it.each([
    "az bicep build",
    "az bicep build --file infra/azure/main.bicep",
    "az bicep build --outfile a.json --file a.bicep",
    "az bicep build --file ../a.bicep --outfile a.json",
    "az bicep build --file a.bicep --outfile /tmp/a.json",
    "az bicep build --file a.txt --outfile a.json",
    "az bicep build --file a.bicep --outfile a.txt",
    "az bicep build --file a.bicep --outfile a.json --stdout",
  ])("stops on: %s", (line) => {
    expect(() => match(line)).toThrow();
  });

  it("leaves every other az command out", () => {
    expect(match("az login")).toEqual(SKIP);
    expect(match('az account show --query "{user:user.name, subscription:name}"')).toEqual(SKIP);
    expect(match("az bicep install")).toEqual(SKIP);
  });
});

describe("everything else", () => {
  it.each([
    "git init -b main",
    'git commit -m "Setup: strict mypy and a smoke test"',
    "code tests/test_m1_model.py",
    "export STATION_TOKEN=$(openssl rand -hex 16); echo \"$STATION_TOKEN\"",
    "read -rs ANTHROPIC_API_KEY",
    "curl -s http://127.0.0.1:1234/v1/models",
    "sleep 5",
    "rm -f crash.db*",
    "grep cases_sha results/local-ts.json ../rookery/results/granite.json",
    "tail -5 NOTES.md",
    "docker compose up --build",
    "ollama pull granite4.1:3b",
    "aws sts get-caller-identity",
    "gcloud auth application-default login",
    "claude mcp list",
    "MODEL_NAME=granite4.1:3b uv run python -m server.evals.run --live",
    "STATION_MODEL=demo docker compose up --build",
    "node scripts/crash.mjs start",
    "# stop it, then:",
    "free -h",
    "sudo uv add requests",
    '"uv" add requests',
    "\\uv add requests",
  ])("is left out: %s", (line) => {
    expect(match(line)).toEqual(SKIP);
  });

  it("leaves a part with no word out", () => {
    expect(commands.matchPart([])).toEqual(SKIP);
  });
});
