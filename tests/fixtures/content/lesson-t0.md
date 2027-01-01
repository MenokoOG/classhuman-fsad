---
kind: lesson
id: t0
order: 1
title: TypeScript setup
badge: B0
short: TS setup
finderLabel: TypeScript setup
tag: Part 1 · Track B
lede: A second project: the same station as a container that works on its own and cannot reach the internet.
---

## Teach

Small: Bash. Node 24 or newer, because this track uses the built-in [node:sqlite](https://nodejs.org/api/sqlite.html). Versions checked 2026-12-09.

| Track A (Python) | Track B (TypeScript) |
|---|---|
| A person asks and waits | A job is saved, then a worker runs it |
| One request, one run | A run survives a restart |
| Offline because you configured it | Offline because the network has no way out |

### Read in the docs

:::docs
- [node:sqlite](https://nodejs.org/api/sqlite.html)
:::

## Steps

### Do

:::steps
Step: Check Node

```cmd lang="bash"
node -v
```

Check: It prints `v24` or higher.

Fix: Install the current LTS with nvm: `nvm install 24`.

Step: Make the project

```cmd lang="bash"
mkdir -p ~/dev/rookery-ts/{src,test,scripts} && cd ~/dev/rookery-ts
git init -b main
```

Create these files.

File: f-t0-1

File: f-t0-2

File: f-t0-3

File: f-t0-4

Check: `cat tsconfig.json` shows `"strict": true`.

Fix: A JSON error later names the file and position. Look for a missing comma.

Step: Install

```cmd lang="bash"
npm install zod@^4
npm install -D typescript@^7 vitest@^5 @types/node@24
```

Check: It writes `package-lock.json` and reports 0 vulnerabilities or lists them. Read the list if there is one.

Fix: A network error names the host it could not reach.

Step: Smoke test and commit

File: f-t0-5

```cmd lang="bash"
npm run check && npm test
git add -A && git commit -m "Track B setup"
git switch -c build
```

Check: vitest reports `1 passed` and you are on the `build` branch.

Fix: If `node_modules` shows in `git status`, fix `.gitignore` first.
:::

## Reference files

```file id="f-t0-1" path="package.json" lang="json"
{
  "name": "rookery-ts",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=24"
  },
  "scripts": {
    "check": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run",
    "build": "tsc -p tsconfig.build.json",
    "start": "node dist/api/main.js",
    "evals": "npm run build && node dist/evals/run.js"
  }
}
```

```file id="f-t0-2" path="tsconfig.json" lang="json"
{
  "compilerOptions": {
    "target": "es2023",
    "module": "nodenext",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "experimentalDecorators": true,
    "skipLibCheck": true,
    "rootDir": ".",
    "outDir": "dist",
    "types": ["node"]
  },
  "include": ["src", "test"]
}
```

```file id="f-t0-3" path="tsconfig.build.json" lang="json"
{
  "extends": "./tsconfig.json",
  "compilerOptions": { "rootDir": "src" },
  "include": ["src"]
}
```

```file id="f-t0-4" path=".gitignore" lang="text"
node_modules/
dist/
*.db
*.db-*
.env
.env.*
results/
```

```file id="f-t0-5" path="test/smoke.test.ts" lang="typescript"
import { expect, it } from 'vitest';

it('runs TypeScript', () => {
  const answer: number = 6 * 7;
  expect(answer).toBe(42);
});
```
