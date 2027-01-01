# 2. Content format: typed blocks, a hand-written inline parser, no markdown-it

Date: 2026-12-31

## Status

Accepted

## Context

The course is 65 lessons, 9 stages and 7 pages of text, code and tables. It was written as one HTML page. This site keeps it as files under `content/` that a person can read and edit, and builds every page from them.

4 things have to hold:

1. No raw HTML and no inline styles reach a page. The Content Security Policy has no `unsafe-inline`, and a lesson file must never be a way to put markup or script on the site.
2. Code is kept byte for byte. The lessons hold 247 reference files and a student types them. One changed character is a broken lesson.
3. Other code walks the content, so it needs a typed tree. The parity test compares it with the source page. The rebuild script replays the lessons' commands and files and runs the tests they state. The progress units need every step id and criterion id.
4. A fault stops the build and names the file and line, so nobody has to hunt for it.

The site follows the pattern of classHuman AI's Outpost 9 course site. That site parses a small header and a few fenced blocks by hand, and hands its prose to markdown-it. This course needs far more block kinds: steps with checks and fixes, criteria, facts, reveals, notes, tables with group rows, weights, 4 kinds of fence.

## Decision

### One format, parsed by hand, into one typed value

A content file is a header of `key: value` lines and a body of blocks. Hand-written parsers in `src/content/` turn the files into one `Course` value at build time (`loadCourse`). The types are in `src/content/types.ts`. The format is described in `docs/content-format.md`.

Prose is one line per paragraph, with a small inline grammar: text, `\` escapes, code spans, `**strong**`, `*emphasis*` and links. `parseInline` turns a line into a typed tree, and React renders that tree. Nothing nests, and a stray `*`, backtick, `[`, `]` or `\` is an error.

markdown-it is not a dependency. With a typed inline tree there is no HTML string for prose, so the only HTML string on the site is highlighted code, and that has its own guard.

A `<` in prose is text. There is no syntax that means "raw HTML".

### Links name lessons, files and pages

A link target is `https://...`, `lesson:<id>`, `file:<id>` or `page:<id>` with an optional `#anchor`. `resolveLink` turns the 3 in-course forms into routes at build time. The validator checks that every target exists. `http:`, `mailto:`, `javascript:`, a relative path and a bare `#anchor` don't parse.

### Fences keep bytes

Text between a fence's open and close lines is kept as it is and never parsed. A fence that holds any character outside plain ASCII must carry the `nonascii` flag, and one that doesn't must not. A no-break space or a look-alike hyphen in code is then visible in review.

### Ids come from position

A step is `<lesson>-s<n>` and a criterion is `<lesson>-c<n>`, counted from 1. Only reference files write their id, as `f-<lesson>-<n>`, and the validator checks it against the file's position. Inserting a step in the middle of a lesson shifts the ids after it, and a student's saved ticks with them. That is a content change that needs a course `version` bump and a line in `CHANGELOG.md`.

### 4 passes, 30 rules

`loadCourse` runs 4 passes and stops after the first one that finds a fault:

1. `validateLayout`: the folder listing. Every path is one the layout allows, and nothing is missing.
2. `validateText`: the raw lines. No hidden character, tab, trailing space or CR outside a fence, no byte order mark, exactly 1 final newline.
3. The parsers: the grammar. A parser stops at the first fault in its file. The loader keeps 1 error per file and goes on, so 1 run names every broken file.
4. `validateCourse`: what needs the whole course. Ids, links, reference files, counts, versions. It reports every fault.

Each fault is a `ContentError` with a file, a line, a field and a detail. Its message is `file:line: field: detail`, the form editors and CI logs link. A pass throws all its faults together as one `ContentErrors`.

The `course.md` header states 8 counts: stages, lessons, steps, break-it steps, criteria, reveals, files and "Not tested" lines. The validator compares them with the parsed course, so content can't shrink or grow by accident.

No parser gets a sliced string. Each gets the file's whole line array and a start line, so the line in an error is the file's own line.

### Plain Node can load it

`src/content` and `src/lib` use relative imports with the `.ts` suffix, `import type` for types, and only syntax that Node can strip. The rebuild script and the build scripts load the same parser the site uses.

## Alternatives considered

- **MDX.** Rejected. It runs code from content, and it gives a component tree, not data the parity test and the rebuild script can walk.
- **Markdown with raw HTML.** Rejected. It breaks the rule against raw HTML, and the source page's 163 `style` attributes show where that leads.
- **markdown-it with most rules off, for prose only.** This is what Outpost 9 does, and keeping it would keep the 2 sites' dependencies the same. Rejected because it returns an HTML string, which needs `dangerouslySetInnerHTML` at every paragraph, and because a library's idea of Markdown is wider than the 5 constructs the course uses. Going back to it means replacing `parse-inline.ts` and the inline renderer and bringing back an HTML-string path for prose.
- **JSON or YAML files.** Easy to parse and typed for free. Rejected because prose and code inside quoted strings are hard to read and hard to review.
- **Ids written on every step and criterion.** Stable when a step is inserted. Rejected for 1.0 because it adds 483 hand-kept ids that nothing in the source has, and the parity manifest already pins the order.
- **Rules in the parsers only, with no validator.** Rejected. A parser sees 1 file. A link to a lesson that doesn't exist, a file id used twice and a wrong count all need the whole course.

## Consequences

- The site has no Markdown library. The parsers, the validator and the loader are about 2,500 lines before tests, and they're ours to keep.
- The format is strict. A second line in a paragraph, a trailing space or a lone `*` fails the build. The message says what to write instead.
- A new kind of block costs a type, a parser branch, a row in the context table, a component and tests. That is on purpose: the set of things a lesson can hold is short and known.
- A content author can't add a `style`, a `script`, an `iframe` or an image. The 1.0 course has none.
- Quiz files have no format yet. A `quizzes` folder fails rule V1 until a later release adds one.
- Line numbers for a few faults are the file as a whole: a bad link in a header value, a count, a finder hit. The detail names the key or the id.
