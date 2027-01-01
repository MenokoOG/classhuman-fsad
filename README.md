# classHuman AI FSAD

Full stack agentic developer: the follow-on course to Outpost 9, from classHuman AI. 65 build-first lessons in 9 stages. You build Rookery, the control system for a Mars settlement where agents propose repairs and people sign them.

Version 1.0.0 is at https://menokoog.github.io/classhuman-fsad/.

This is an independent course. Anthropic, Amazon Web Services, Microsoft, Google, Ollama and the other companies named in it did not make, review or endorse it.

## Screenshots

These were taken with Playwright from the static build, served locally.

| | Light | Dark |
|---|---|---|
| Home | ![The home page in light colors: the course title over a Mars scene with domes, a tower and a rover.](docs/screenshots/home-light.png) | ![The home page in dark colors, with the same Mars scene under a dark top bar.](docs/screenshots/home-dark.png) |
| A lesson | ![The lesson "Model and runtime" in light colors: the mental model on the left, the steps with a command on the right.](docs/screenshots/lesson-light.png) | ![The same lesson in dark colors.](docs/screenshots/lesson-dark.png) |
| Finder | ![The "Pick a problem" page in light colors, with 1 problem chosen and its lesson shown below.](docs/screenshots/finder-light.png) | ![The same page in dark colors.](docs/screenshots/finder-dark.png) |
| Progress | ![The Progress page in light colors: counts of lessons, steps and criteria, and the download button.](docs/screenshots/progress-light.png) | ![The same page in dark colors.](docs/screenshots/progress-dark.png) |

## How it works

The site explains itself at `/how-it-works/`, linked from the top bar. That page covers what the course holds, where progress is saved, the progress file, offline use and privacy. Its counts and its example file are built from the course, so they can't drift from it.

The site is static. It has no server, no accounts and no analytics, and it asks no other site for anything.

## Develop

You need Node.js 24 (see `.nvmrc`) and npm. Run these from the repository root.

```bash
npm ci
```

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build
```

```bash
npm run test:e2e
```

`npm run build` writes the site to `out/` in 4 steps:

1. `next build`
2. `scripts/add-font-preloads.mjs` links the 3 fonts every page starts with.
3. `scripts/add-csp-hashes.mjs` writes a Content Security Policy into each page.
4. `scripts/build-service-worker.mjs` writes `out/sw.js`.

The order matters, and [ADR 0004](docs/adr/0004-browser-hardening.md) says why. `node scripts/size-report.mjs --check` then compares the build with its size budget.

The browser tests serve `out/` at `http://127.0.0.1:4173/classhuman-fsad/`, the same sub-path GitHub Pages uses. They need Playwright's Chromium: `npx playwright install chromium`.

2 checks need files this repo doesn't hold, so they're skipped unless you point at them:

- `FSAD_SOURCE_HTML=/path/to/index.html npm test -- tests/parity` reads the page the course was converted from and compares it with `content/` again. Without it, a committed manifest stands in for the page.
- `OUTPOST9_OUT=/path/to/its/out npm run test:e2e -- storage-isolation-o9` runs both courses on 1 origin and checks that neither changes the other's data. It needs a build of Outpost 9.

### Content

The course is text files under `content/`, read by parsers in `src/content/`. A malformed file, a repeated id, a broken link or a count that doesn't match stops the build with the file and line. [docs/content-format.md](docs/content-format.md) is the reference.

### Lesson rebuild

The course states how many tests pass after each lesson. `npm run rebuild` checks the final counts: it writes every lesson's files into a temp folder, runs the lessons' own install lines from an allowlist, then runs the finished project's tests. It expects 342 passed and 3 skipped for Python, a clean type check, and 39 passed for TypeScript.

Install the pinned tools first. They go into `.tools/`, which git ignores, and each download is checked against a SHA-256.

```bash
node scripts/rebuild.mjs --install-tools
```

```bash
npm run rebuild
```

`npm run rebuild:lessons` checks the stated count after every lesson. It's slower, and CI doesn't run it. [ADR 0006](docs/adr/0006-rebuild-tests.md) has the details.

### Progress

Progress stays in the reader's browser, in localStorage under `classhuman-fsad:progress:v1`. The Progress page downloads it as a Markdown file, `fsad-progress-YYYY-MM-DD.md`, and reads one back. A SHA-256 checksum catches a damaged or hand-edited file. It doesn't prove who made the file: progress is self-reported. [ADR 0003](docs/adr/0003-progress-model-and-file.md) documents the format and every rejection code.

### Offline

The first visit saves the whole course on the device, about 27 MB. After that it opens with no network. Only `npm run build` makes the service worker, so `npm run dev` runs without it. A new release waits until the reader presses "Reload to update".

### Secret scan

`npm run scan:secrets` runs [gitleaks](https://github.com/gitleaks/gitleaks) over the git history and `out/`. It looks for the binary at `.tools/gitleaks`, then on your `PATH`. CI downloads version 8.30.1 and verifies its checksum.

## Deploy and roll back

`.github/workflows/deploy.yml` publishes a release to GitHub Pages. It starts when a tag such as `v1.2.3` is pushed, or when someone runs it by hand with a tag.

1. **verify** refuses a tag that isn't on `main` or doesn't match `package.json`. Then it runs the same gates as CI, and keeps a CycloneDX list of every package with the run.
2. **rebuild** runs the lesson rebuild at the tag.
3. **deploy** publishes the build. It's the only job with write access, and it runs no project code.
4. **smoke** checks the home page and its version, a lesson, a stage and the service worker on the live site.

You can point the smoke check at any copy of the site:

```bash
node scripts/smoke-check.mjs https://menokoog.github.io/classhuman-fsad/ --expect-version 1.0.0
```

Nothing rolls back on its own. If the smoke job fails, the new release is live and a person decides. To roll back, open Actions, choose the deploy workflow, choose "Run workflow" and enter the previous release tag. 1.0.0 has no earlier tag, so its only fallback is to unpublish the Pages site.

The workflow needs 2 repository settings: the Pages source is "GitHub Actions", and the `github-pages` environment allows both the `main` branch and `v*.*.*` tags. A manual run starts on `main` and carries the tag as an input.

## Not tested

- No real phone, no Firefox and no Safari. The browser tests run in Chromium only.
- No screen reader pass. axe finds only a share of the problems. It runs on every page in 2 combinations of color theme and width, and on a named set of pages in all 4.
- No live step of any lesson was run for this site: no Docker, no Ollama, no model call, and no AWS, Azure or Google account. The 3 tests that need a database server stay skipped. The course's own "What was tested" page says what its author ran.
- No strict mypy run on the rebuilt project, and no build of the web front end in lesson m6.
- The count after every lesson isn't checked in CI, only the final counts.
- Outpost 9 leaving this site's data alone isn't checked in CI, which has no build of it. It's checked by hand before a release.
- Nobody watches the lessons' own packages for advisories.
- The rollback path, until a second release exists.
- The live site beyond the 4 smoke checks.
- Whether the exam maps still match the vendors' current outlines. Each map carries the date it was checked.
- The links to other sites. A dead link is possible.

## Decisions

Architecture decisions are recorded in [docs/adr](docs/adr).

## Security

See [SECURITY.md](SECURITY.md).

## License

Code and course content are under the Apache License 2.0. See [LICENSE](LICENSE).

The fonts (Chakra Petch, Figtree, JetBrains Mono) are bundled from the Fontsource packages and stay under the SIL Open Font License 1.1.
