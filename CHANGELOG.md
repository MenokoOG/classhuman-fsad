# Changelog

All notable changes to this project are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.1] - 2027-01-01

### Added

- "How it works" has a new section, "Why so much code?". It says what classHuman AI believes about code.

## [1.0.0] - 2027-01-01

### Added

- The course: 65 lessons in 9 stages, with 296 steps, 58 break-it steps, 187 criteria, 97 self-checks and 247 reference files. It's kept as text files in `content/`, and a fault stops the build with the file and line.
- A parity test that compares the course with the page it was converted from, text and code.
- Pages for home, each stage and each lesson, the exam maps, the topic finder, what was tested, about, how the site works, and progress. They follow the system's light or dark setting.
- Progress saved in the browser: a box per lesson, step and criterion. It can be downloaded as a readable Markdown file with a checksum, brought back after a confirm step, and reset. A damaged, edited or foreign file is refused with a reason and changes nothing.
- A trainer notes switch that opens every answer and every "If it fails".
- Offline use: the first visit saves the whole course, about 27 MB. A new release waits until the reader presses "Reload to update".
- A web app manifest and icons.
- A Content Security Policy in every page, built from hashes of its inline scripts, with no `unsafe-inline` and no `unsafe-eval`.
- Error boundaries, so a fault in 1 part of a page stays in that part.
- `npm run rebuild`: writes the lessons' files into a temp folder, runs the finished project's tests and compares the counts with the ones the course states.
- Browser tests for every page type: accessibility at WCAG 2.2 AA with axe, layout at phone and desktop widths, offline use, storage isolation from Outpost 9, data egress, the policy, and the progress file.
- CI with pinned actions and read-only permissions, a secret scan, a dependency audit and a size budget.
- A tag-driven deploy to GitHub Pages with a package list (SBOM) and a smoke check of the live site.
- Fallback fonts sized to match, and preloads for the first 3 fonts, so text doesn't move while a page loads.
- ADRs 0001 to 0006, the content format reference, `SECURITY.md` and screenshots.

### Changed

- The size budget for the whole build is 28,000,000 bytes. It was first guessed at 25,000,000, before anything was built. The real build is about 26.7 MB, because each lesson's text ships twice: once in its page, and once in the data file the browser loads when a reader follows a link.
