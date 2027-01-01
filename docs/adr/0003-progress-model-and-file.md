# 3. Progress model and file

Date: 2026-12-31

## Status

Accepted

## Context

The course has no accounts and no server. A student's progress lives in their browser's localStorage. They need a way to back it up and to move it to another browser, and the site must refuse a file that is malformed, from another format or format version, or changed after export.

The file is also something a person may open. It should read as plain text.

The course has 3 kinds of box a student ticks: a lesson's "Done" box, a box per step, and a box per criterion. The 1.0 course has 548 of them across 65 lessons. It ships no quizzes, so there's no score to keep.

The site follows the pattern of classHuman AI's Outpost 9 course site. Its ADR 0002 set the progress file format for that site, and this record starts from it. The header, the checksum rule, the 10 error codes and the order of the checks are kept. The state and the body of the file change.

## Decision

### What progress holds

```ts
interface ProgressState {
  formatVersion: 1;
  courseId: string;            // "fsad"
  courseVersion: string;       // content version at the last write
  completedLessons: string[];  // lesson ids
  doneSteps: string[];         // step ids, <lessonId>-s<n>
  metCriteria: string[];       // criterion ids, <lessonId>-c<n>
}
```

3 lists of ids, each sorted by code unit, with no repeats. Nothing else is stored. Every number a page shows (lessons done, boxes ticked in a lesson, lessons done in a stage) is worked out from these lists and the course each time.

The 3 kinds of box are independent. Ticking every step of a lesson doesn't tick the lesson.

There are no quiz results. The reveal blocks in the lessons hold no state and save nothing.

The browser keeps this state as JSON under the key `classhuman-fsad:progress:v1`. Every read is treated as untrusted input, because other sites on the same `github.io` origin can write to that key. A stored item over 262,144 characters isn't parsed. What is parsed goes through `validateProgressState`:

- a plain object with exactly the 6 keys
- `formatVersion` is 1
- `courseId` is a lowercase slug of at most 64 characters
- `courseVersion` looks like `1.2.3` and has at most 32 characters
- each list holds at most 2,000 ids, each a lowercase slug of at most 64 characters, with no repeats

The store then checks that `courseId` is this course. A read that fails any check starts the course fresh in memory and says so on the page. The stored item stays until the student's next change, a reset or an import writes over it.

The store never writes what it couldn't read back. A save goes through the same validator first, and only the 6 fields are written. A state that is valid and still comes to more than 262,144 characters isn't written: it's reported as a failed save and stays in memory. The 1.0 course can't reach that, because every box ticked is about 8,000 characters. A store can't be made for a course id or version that fails these checks.

A failed save keeps the change in memory until the next read of storage. When another tab writes, this tab reads storage again and the last write wins, so the unsaved change and its notice go.

### The file

Plain UTF-8 Markdown, named `fsad-progress-YYYY-MM-DD.md` by the student's local date. The Markdown is the data. There is no hidden copy.

```markdown
---
format: fsad-progress
formatVersion: 1
courseId: fsad
courseVersion: 1.0.0
appVersion: 1.0.0
exportedAt: 2026-12-31T18:04:05.000Z
checksum: sha256:<64 lowercase hex characters>
---

# classHuman AI FSAD progress

> Your progress in the classHuman AI FSAD course.
> To use it, open the Progress page of the course and choose this file.
> A file that was edited by hand is rejected.

## Completed lessons

- m1
- setup

## Steps done

- m1-s1
- setup-s1

## Criteria met

- m1-c1
```

Rules:

1. The header is 7 `key: value` lines, in the order shown, between 2 `---` lines.
2. The title line comes next. Lines that start with `> ` are notes for people, and the parser skips them up to the first heading.
3. The 3 headings come in the order shown. Each is always written, even when its list is empty.
4. An item is `- <id>` and nothing else. The id is a lowercase slug.
5. Blank lines are skipped. Every other line must be the next thing the format allows. An unknown heading is an error, and so is a known heading that comes twice or out of order.
6. Line endings may be LF or CRLF.

The file holds no lesson titles. Outpost 9 writes `- <id>: <title>`, and the title is free text the checksum doesn't cover. Bare ids leave nothing in the body that can change without the checksum changing, apart from blank lines, note lines and the order of items in a section.

### The checksum

The checksum is SHA-256 over the UTF-8 bytes of the canonical JSON of the parsed state: object keys sorted by UTF-16 code unit, no whitespace, each list sorted by code unit. It covers the 6 state fields: `completedLessons`, `courseId`, `courseVersion`, `doneSteps`, `formatVersion` and `metCriteria`. It doesn't cover `appVersion`, `exportedAt` or the note lines. Those 2 header values are still checked by form: `appVersion` like `courseVersion`, and `exportedAt` as a real time in the exact form `toISOString()` writes, so a 99th day or the 31st of February is a `BAD_HEADER`.

The checksum catches damage and casual hand edits. It doesn't prove who wrote the file. There is no signature and no secret. Anyone can compute a valid checksum for any state, so a progress file is a self-report.

### Reading a file

`parseProgressFile(bytes, { hash, course })` returns the state or 1 error. The file's name is never checked. The checks run in this order, and the first failure wins:

| Order | Code | Meaning |
|---|---|---|
| 1 | `TOO_LARGE` | Over 1,048,576 bytes. Judged on the byte length, before the bytes are decoded. |
| 2 | `NOT_TEXT` | Not valid UTF-8. |
| 3 | `NO_HEADER` | Line 1 isn't `---`, or the file ends inside the header. |
| 4 | `BAD_HEADER` | A header line doesn't start with its expected key, its value has the wrong form, or line 9 isn't the closing `---`. |
| 4 | `WRONG_FORMAT` | `format` isn't `fsad-progress`. An Outpost 9 progress file lands here. |
| 4 | `UNSUPPORTED_VERSION` | `formatVersion` isn't `1`. The message names both versions. |
| 5 | `WRONG_COURSE` | `courseId` isn't this course. |
| 6 | `BAD_SECTION` | The title line is missing, a section is missing, extra or out of order, a line isn't `- <id>`, or a list breaks a shape rule (a repeat, more than 2,000 items, an id over 64 characters). |
| 7 | `CHECKSUM_MISMATCH` | The data doesn't match the checksum. |
| 8 | `UNKNOWN_ITEMS` | The file names an id this course doesn't have in that list. The error lists them. |

The header lines are read top to bottom, and the format name and version are judged at their own lines, 2 and 3. So a file from another format is named as such even when a later header line is damaged.

A rejected file changes nothing. A good file is shown to the student first as 3 counts, and replaces the browser's progress only after they confirm. Import replaces. It doesn't merge.

### Ids the course doesn't have

Saved progress can name ids from an older or newer content version. Those ids stay in storage, count toward no number, and are left out of an export. The page says how many there are. Outpost 9 writes them into the file, and the file is then refused on import. Here the caller of `serializeProgress` passes the state through `keepKnownItems` first, so a file this site writes is one this site reads.

### Code shape

The codec is `src/progress-file/`, 8 files. The serializer and the parser make no browser call. The hash function is passed in, and `src/lib/sha256.ts` supplies the Web Crypto one. `example-progress-file.ts` is the 1 file that gets that function itself, at build time. Because Web Crypto is asynchronous, `serializeProgress` and `parseProgressFile` return promises. The parser is a hand-written line parser, so no Markdown library ships to the browser.

`buildExampleProgressFile(index, appVersion)` writes the example on the how-it-works page with `serializeProgress` and reads it back with `parseProgressFile`. The build fails if the example doesn't read back, so the page can't show a file the site would reject.

## Alternatives considered

- **Keep Outpost 9's state and add the 2 new lists to it.** Rejected. It would carry `quizResults` and its file section with nothing to fill them, and dead code stays out.
- **One list of ticked ids for all 3 kinds of box.** Smaller. Rejected because the kind would then have to be read back out of the id's spelling, and an id in the wrong place couldn't be caught.
- **Keep lesson titles in the file.** Easier to read. Rejected because the titles are text the checksum doesn't cover.
- **A readable summary plus an embedded JSON block.** Easier to parse. Rejected because the summary and the data could disagree.
- **Signing the file.** Out of scope. A static site has nowhere to keep a signing key.
- **Partial import of a file with unknown ids.** Rejected for version 1. The file is refused and the unknown ids are listed, so nothing is dropped without the student seeing it.
- **Reading an Outpost 9 file, or the source page's old key `classhuman-fsad-progress-v1`.** Rejected. Neither holds this course's ids in this shape. The old key is never read, written or removed.

## Consequences

- A student can read, keep and move their progress with no account.
- The parser is strict. A file that an editor re-saved with other line endings still loads. A file with a changed id, heading or header value doesn't.
- A progress file can't be used as proof of anything. It's self-reported.
- With every box ticked, the stored item and the file are each about 8 KB, far under both caps.
- A change to the state shape needs `formatVersion: 2`, a new storage key, and a reader for version 1 files. In the browser this follows expand and contract: read the old key, write the new key, and remove the old key in a later release.
- Where Web Crypto is missing, such as a page opened over plain http, export and import are turned off and the page says why.
- A file made by an older content version loads as long as every id in it still exists. If a lesson, step or criterion was removed since, the file is refused with `UNKNOWN_ITEMS`.
- Quiz results, if practice questions ever ship, need a new format version. This one has no place for them.
