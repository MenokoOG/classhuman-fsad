# 6. Rebuild tests: replay from content, allowlisted commands, committed locks under neutral names

Date: 2026-12-31

## Status

Accepted

## Context

The course tells the reader what they'll see. 65 lessons each state a test count, and the "tested" page states the totals for the 2 finished projects: 342 passed and 3 skipped for the Python project, and 39 passed with a clean type check for the TypeScript project. If a reader follows the lessons and gets a different number, the course is wrong and nobody knows until a reader says so.

The only honest check is to do what the reader does. Take the files and the commands the lessons show, in lesson order, and run the tests.

3 things make that harder than it sounds:

1. The commands come from content files. A script that runs text from a content file is a way to run anything on the machine that builds the site.
2. The lessons install 43 third-party packages by name, many with an open version range. What they resolve to changes from week to week.
3. The author's own finished trees exist, but they aren't in this repo, and a check that copies from the finished answer proves nothing about the lessons.

## Decision

### Replay from the content, and from nothing else

`scripts/rebuild.mjs` loads the course with the same `loadCourse` the site uses, so it reads exactly what the pages show. `scripts/rebuild/plan.mjs` turns the course into a flat list of actions: write a file, run a command, skip a command, check a count. The plan is made before anything runs, and `tests/integration/rebuild-plan.test.ts` holds a snapshot of every replayed and skipped line.

The script never reads the author's finished trees. Every file in the rebuilt projects comes from a reference file in a lesson, from an allowed command, or from a tool the lessons name.

The work happens in a new temp folder with 2 project folders, `rookery` and `rookery-ts`, and a second temp folder that stands in for the home folder. The script refuses to start under a folder that is inside a git repo. Both folders are removed at the end unless `--keep` is given.

### Files

- Reference files are written in lesson order, and the last one shown for a path wins. `server/model/factory.py` is written 7 times.
- A file goes to the repo its stage names. A path that starts with `rookery-ts/` goes to the TypeScript project from any lesson. Lessons c1 and c8 do that for 6 files.
- 1 reference file is marked as an append. It's added to the end of `pyproject.toml`.
- Each written file ends in exactly 1 newline.
- Every path is checked before a write: no `..` part, no leading slash or `~`, no backslash, and the resolved path must stay inside the project folder with no symlink on the way.

### Commands: 10 shapes, no shell

`scripts/rebuild/read-lines.mjs` splits a command fence into lines and `&&` parts without a shell. `scripts/rebuild/commands.mjs` matches each part against 10 shapes:

| Shape | What the script does |
| --- | --- |
| `cd ~/dev/rookery` or `cd ~/dev/rookery-ts` | changes which project the next lines apply to |
| `cd` to any other folder | skips every line until as many `cd ..` lines bring the lesson back, or to the end of the step when the depth can't be read from the line |
| `mkdir -p` with paths | makes the folders itself |
| `touch` with paths | makes the files itself, and never changes a file that exists |
| `cp -r ../rookery/<folder> .` | copies that folder itself, from the rebuilt Python project, after checking every destination path |
| `echo "<text>" >> .gitignore` | appends the line itself |
| `uv add` with package specs | runs uv |
| `uv sync` | runs uv |
| `npm install` with package specs | runs npm with `--ignore-scripts` |
| `az bicep build --file <a> --outfile <b>` | runs the Bicep CLI with the same 2 paths |

Everything else is skipped and logged with the reason. That covers docker, ollama, the cloud CLIs, git, curl, servers, and the lessons' own `pytest`, `mypy` and `ruff` lines. The script runs the tests itself, so it controls the arguments. Fences in a "break it" step and in note blocks are never read at all.

A command that starts as one of these shapes but then holds a shell character, a URL, a path, an archive file name or an option the shape doesn't list stops the run with exit code 2. It isn't skipped, because a half-understood install line is the dangerous case.

Programs are started with no shell, each in a process group of its own, with stdin closed. Each one gets a short environment: `PATH`, `HOME`, `LANG`, `UV_CACHE_DIR`, `UV_PYTHON`, `npm_config_cache` and `CI`. No token or cloud setting from the caller reaches a lesson's test. Each program has a time limit: 5 minutes for an install, 8 for a test run, 3 for the type check, 1 for Bicep. On a timeout the whole group is killed, its output is let go, and the run stops at the limit.

On 2026-12-31 the plan held 247 file writes, 64 replayed command lines, 332 skipped lines and 149 fences that are never read.

### 3 ways to run it

- **Lesson by lesson** (`--mode lessons`). Runs the real `uv add` and `npm install` lines as they come up. After each lesson it runs that lesson's test and compares the count with the one the lesson states. After c1 and c8, which add TypeScript files but state no vitest count, it runs the type check and the TypeScript tests too. This takes about 5 minutes and is run by hand.
- **Finished tree** (the default, and what CI runs). Replays every file, installs from the committed lock files, then runs each suite once. The expected totals aren't in the script. They're read from `content/pages/tested.md`, and the script first checks that the lessons' own counts add up to the same total.
- **Fresh** (`--fresh`). The finished tree, but the install lines run for real. It shows drift between today's packages and the lessons. It's run by hand and doesn't gate anything.

Exit code 0 means every count matched, 1 means a count differed, and 2 means the run couldn't be trusted: a bad path, a bad command, a failed install, a timeout, a tool that fails its hash, a lesson that doesn't state exactly 1 count, or a fault in the script.

A count matches only when the runner's own summary line, on standard output, holds the stated passed and skipped numbers and no other kind: a failed, deselected or unexpectedly passing test is a difference.

### Lock files under neutral names

The 4 dependency files of the 2 lesson projects are committed in `rebuild/locks/`, each with `.txt` added to its name: `pyproject.toml.txt`, `uv.lock.txt`, `package.json.txt` and `package-lock.json.txt`.

They come from a lesson-by-lesson run with `--write-locks`. That's the only way they're made, and a run where a count differs writes nothing.

The `.txt` suffix is there because a code host reads manifests and lock files by name, wherever they sit. Under their real names, these files would list the lesson packages as the site's own dependencies, and an alert on one could only be closed by changing a lesson.

Before a finished-tree run uses them, the script checks 2 things and stops with exit code 2 if either fails:

1. They fit the lessons. `pyproject.toml.txt` must list exactly the packages the lessons install, main and dev groups apart, with the extras the lessons ask for and each version range a lesson wrote. Everything else in the file must equal the lessons' text. `package.json.txt` must match the lesson's file in every other key, list exactly the lessons' package names, and hold a version inside each range a lesson wrote.
2. They fetch from public registries only. Every package in `uv.lock.txt` must come from `pypi.org`, every file from `files.pythonhosted.org` with a SHA-256 hash, and every entry in `package-lock.json.txt` from `registry.npmjs.org` with a SHA-512 hash. A git repo, a local path, a link or another host is refused, and so is any line of `uv.lock.txt` in a form uv doesn't write and any npm lock that isn't format 3.

Then `uv sync --locked` and `npm ci --ignore-scripts` install exactly what the locks name. No lesson package runs an install script: the TypeScript project passes its type check and its 39 tests without one.

### What uv wrote

The lessons add some packages more than once, and the check above depends on what uv does then. The first real run settled it:

- `anthropic` is added 3 times: plain, with `[bedrock]`, then with `[vertex]`. uv wrote 1 entry, `anthropic[bedrock,vertex]>=2.19,<3`. Extras add up, and the last version range stands.
- A package added with no range gets a floor at the version uv chose, such as `pymongo>=4.20.3`.
- Names are written in lower case: `types-PyYAML` became `types-pyyaml`.
- The block that lesson w0 appends to `pyproject.toml` stayed in place through the 3 `uv add` lines that follow it.

So the check compares names in lower case with `-`, `_` and `.` folded together, requires the union of the extras, and requires a version range only where a lesson wrote one.

### Tools pinned by hash

`rebuild/tools.json` pins 3 downloads, each with its URL on `github.com` and the SHA-256 its publisher gives:

| Tool | Version | Where the hash comes from |
| --- | --- | --- |
| uv | 0.14.0 | the release's own `.sha256` file |
| Python | 3.13.18 (python-build-standalone 20261215) | the release's `SHA256SUMS` file |
| Bicep CLI | 0.50.24 | the digest GitHub lists for the release file, since the release has no checksum file |

`node scripts/rebuild.mjs --install-tools` downloads them into `.tools/`, which git ignores, and checks each hash. Every run then checks all 3 hashes again and unpacks the tools into that run's own temp home folder. A run never executes a file that an earlier run could have changed.

Python is pinned the same way as the other 2 tools, with `UV_PYTHON` set to the unpacked interpreter's path. uv can download a Python by itself, but then the interpreter wouldn't be checked against a hash this repo holds. The lessons ask for Python 3.12 or later, and the course's own Dockerfile uses 3.13.

`az` isn't installed. The lesson's `az bicep build` line is replayed through the Bicep CLI, which is the program `az` would call. It writes `infra/azure/main.json`, and 2 tests of lesson f7 read that file.

Node comes from `.nvmrc`. The script stops if the running Node's major version differs.

### Its own job in CI

The `rebuild` job in `.github/workflows/ci.yml` runs the finished-tree mode on every push and pull request that the `test` job runs on. It is separate from `test` because it installs third-party lesson packages and runs their code:

- It reads no secret, and its token can only read the repo. The checkout keeps no credential.
- It writes no package cache, so nothing it touches is restored into another job.
- It uploads nothing. No file it makes reaches the built site.
- It stops after 40 minutes.
- Its 2 actions are pinned to the same commits as the `test` job.

It has 3 commands: install the site's own packages without their install scripts, because the content loader imports 1 of them; install the 3 tools by hash; run the rebuild. Run in that order on the build machine on 2026-12-31, they took 28, 34 and 127 seconds. Most of the last one is 2 installs with an empty cache, 48 seconds for `uv sync --locked` and 42 for `npm ci`.

## Alternatives considered

- **Copying the author's finished trees and running their tests.** Rejected. It would check the answer and say nothing about the lessons. One of them also carries a live tool hook, so it's kept away from automated runs.
- **Running the lessons' command fences through a shell.** Rejected. It's the shortest script and it hands the build machine to whoever edits a lesson.
- **A block list of dangerous commands.** Rejected. A list of what's allowed fails closed when a lesson shows something new.
- **Running the lessons' own `pytest` lines.** Rejected. The script needs to pick the arguments and read the summary line, and a lesson line could carry options.
- **Lock files under their real names.** Rejected for now, for the alert noise described above. The cost is in the consequences.
- **No lock files, fresh installs in CI.** Rejected. CI would go red when an upstream package ships a breaking release, with no change in this repo.
- **`uv add --frozen` in the finished-tree mode.** Rejected. It edits `pyproject.toml` without resolving, so it can't stand in for the real command.
- **Letting uv download Python.** Rejected, as above.
- **Installing the Azure CLI for 1 command.** Rejected. It's a large install, and the Bicep CLI alone does the work.
- **Running the replay inside a container.** Not done. The job already has no secret, no write access and no output that ships, and a container would add a second set of images to pin.

## Consequences

- The course's 65 stated counts and its 3 totals are now checked by machine. On 2026-12-31 the lesson-by-lesson run matched 65 of 65, and the finished tree gave 342 passed and 3 skipped, and 39 passed.
- The lesson packages are unaudited by design. They're test subjects. No scanner watches `rebuild/locks/`, so nobody is told when one of them gets an advisory. What limits the harm is the job they run in, not a review of the packages.
- The claim that a code host ignores the `.txt` files is a hypothesis until the repo is pushed. The check: after the first push, the dependency graph lists the site's npm packages and nothing from `rebuild/locks/`.
- The lock files age. Refreshing them is a lesson-by-lesson run with `--write-locks`, then a commit. A `--fresh` run shows if today's packages still pass before anyone refreshes.
- The 3 tool pins aren't watched by Dependabot. A new uv, Python or Bicep version is a hand edit of `rebuild/tools.json` with the publisher's new hash.
- The tools are Linux x64 builds. The rebuild runs in CI and under WSL. It doesn't run on macOS or on Windows outside WSL.
- A lesson that shows a new kind of command gets that line skipped, not run. The snapshot test fails until someone reads the new line and accepts it, and if the line was needed, a count will differ.
- A lesson's test code runs as the CI user with network access. The short environment keeps the caller's settings away from it, and the job's limits keep it away from anything worth taking. It isn't a sandbox.
- When a count differs, the fix belongs in the content or goes to the owner. The script has no way to patch a project from anywhere else.
