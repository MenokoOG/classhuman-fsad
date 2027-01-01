---
kind: page
id: setup
---

### Before you start

- A bash shell. The commands were written for Ubuntu, including Ubuntu in WSL on Windows. Most should work on macOS too. The repo lives in `~/dev/`.
- uv, git, and Node 22.18 or newer for the Python track's web screen. Track B needs Node 24 or newer.
- Docker, for packaging and the sealed container in Track B.
- Part 2 live runs only: `ANTHROPIC_API_KEY` in your environment, never in a file. Steps marked "This step spends money" call the real API, so set a spend limit first.
- The local models line is free. It wants about 4 GB of free memory, and no graphics card.
- Everything else runs on a fake model with no network and no cost.

### How each lesson works

1. Do the Setup lesson first, then go in the order of the nav. Do the required stages in order. After them, pick the cloud you need.
2. Read each reference file whole, at the bottom of the lesson. Then type it yourself, without pasting.
3. Add the tests, try the design question, write the code, run the checks, break it on purpose.
4. Answer each try-first and self-check question out loud before you open it.
5. Tick Done. Progress stays in this browser.

### The system you will build

Rookery comes in two versions. The first is Python with a TypeScript screen. The second is TypeScript with NestJS: agents in containers that keep working and cannot reach the internet.

```flow
React screen -> HTTP API -> agent loop -> model seam -> local model        (Part 1, and the local line)
 (approve)         |            |                    -> Claude API, Bedrock, Vertex  (Part 2)
                   |            |                    -> Nova, Azure OpenAI, Gemini  (Parts 3 to 5)
                   |        tool registry --read--> SQLite, MongoDB, Valkey, Postgres
                   |            |
                   |          write
                   |            v
                   +-- approve -> proposal queue --run once--> the same database
```

One idea holds it together: the model can read, and it can ask. Only a person's request reaches the code that writes.

> The person who designs, builds, runs and secures an agentic system end to end. The critical idea: you own the whole stack.

Each module here is one layer of that stack.

The model changes from stage to stage. The loop, the evals and the gate stay.

:::note title="How the lessons are paced"
Each step is one action and one check, with fixes folded underneath. Boxes marked "Good place to stop" are natural breaks. If a step fails twice, write the exact error in NOTES.md and come back to it.
:::

Small: Progress saves in this browser, on this device only. Each lesson counts the boxes you've ticked. Clearing your browser data clears it.
