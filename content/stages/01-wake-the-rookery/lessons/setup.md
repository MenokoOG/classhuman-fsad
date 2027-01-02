---
kind: lesson
id: setup
order: 1
title: Setup in bash
badge: 0
short: Setup
finderLabel: Setup
tag: Setup
lede: An empty folder to a passing, type-checked Python test.
---

## Teach

Small: Every command on this page is bash. On Windows, use WSL. The repo lives in `~/dev/`.

## Steps

### Do

:::steps
Step: Check uv, Node and git

```cmd lang="bash"
uv --version
node -v
npm -v
git --version
```

Check: All four print a version. Node is **22.18 or newer**; it is only used for the web screen. uv installs Python for you.

Fix: No uv: follow [the uv install page](https://docs.astral.sh/uv/getting-started/installation/), then open a new terminal. No Node: install a current LTS with nvm or from nodejs.org.

Step: Make the repo

```cmd lang="bash"
mkdir -p ~/dev/rookery && cd ~/dev/rookery
git init -b main
mkdir -p server tests
touch server/__init__.py tests/__init__.py
```

Check: `pwd` ends in `/dev/rookery` and starts with your home folder.

Fix: In WSL, if the path starts with `/mnt/`, you're on the Windows side. Run `cd ~` and repeat.

Step: Add the project files

Create these two files. `strict = true` makes mypy hold you to full types.

File: f-setup-1

File: f-setup-2

Check: `cat pyproject.toml` shows `strict = true`.

Fix: A TOML parse error later means a missing quote or bracket. The message gives the line.

Step: Install the packages

```cmd lang="bash"
uv sync
```

Check: It creates `.venv` and `uv.lock`. Commit the lock file.

Fix: A certificate or network error: read the first line, which names the host it could not reach.

Step: Write a smoke test

File: f-setup-3

```cmd lang="bash"
uv run mypy && uv run pytest
```

Check: mypy says `Success` and pytest says `1 passed`.

Fix: `command not found: pytest`: put `uv run` in front.

Step: Commit, then leave main

```cmd lang="bash"
git add -A
git status
git commit -m "Setup: strict mypy and a smoke test"
git switch -c build
```

Check: `git branch --show-current` prints `build`.

Fix: If `.venv` shows in `git status`, check `.gitignore` before committing.
:::

:::note title="Run checks module by module"
The evals do not exist until Module 5. Until then use `uv run mypy && uv run pytest`.
:::

### Daily routine

```cmd lang="bash"
cd ~/dev/rookery
git status && git log --oneline -3
tail -5 NOTES.md
```

## Reference files

```file id="f-setup-1" path="pyproject.toml" lang="toml"
[project]
name = "rookery"
version = "0.2.0"
requires-python = ">=3.12"
dependencies = ["fastapi>=0.166,<0.167", "httpx>=0.28", "pydantic>=2.9", "uvicorn>=0.32"]

[dependency-groups]
dev = ["mypy>=1.13", "pytest>=8.3"]

[tool.uv]
package = false

[tool.pytest.ini_options]
pythonpath = ["."]
testpaths = ["tests"]

[tool.mypy]
strict = true
plugins = ["pydantic.mypy"]
files = ["server", "tests"]
```

```file id="f-setup-2" path=".gitignore" lang="text"
__pycache__/
.venv/
.mypy_cache/
.pytest_cache/
node_modules/
web/dist/
openapi.json
.env
.env.*
*.db
*.db-*
```

```file id="f-setup-3" path="tests/test_smoke.py" lang="python"
def test_python_runs() -> None:
    answer: int = 6 * 7
    assert answer == 42
```
