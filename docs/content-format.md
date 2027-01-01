# Content format

Every page of the course is built from the text files under `content/`. This page says how those files are written. The parsers are in `src/content/`, and `loadCourse()` reads, parses and checks everything at build time. A fault stops the build with a message of the form `file:line: field: detail`.

The why is in [ADR 0002](adr/0002-content-format.md).

## Layout

```
content/
  course.md
  stages/
    01-wake-the-rookery/
      stage.md
      lessons/
        setup.md
        m1.md
  pages/
    home.md  laws.md  setup.md  exam-maps.md  finder.md  tested.md  about.md
```

- A stage folder is named `NN-<stage id>`, where `NN` is the stage's `order` in 2 digits.
- A lesson file is named `<lesson id>.md`.
- Any other file or folder under `content/` is an error.

## File rules

1. UTF-8, no byte order mark, LF line ends, exactly 1 final newline.
2. Line 1 is `---`. Header lines follow. The next `---` line ends the header. The rest is the body.
3. Outside a fence's content: no tab, no trailing space and no hidden character (see below). A fence's opening line is checked like prose.
4. Raw HTML has no meaning. A `<` in prose is text.

## Header

A header line is `key: value`. The value is the text after `: `, used as is. An unknown key, a repeated key, a missing required key or an empty value is an error.

Value types: **text** (shown as is), **inline** (parsed as prose), **slug** (`a-z`, `0-9` and single hyphens), **int** (a whole number from 1 up), **semver** (`1.0.0`), **flag** (the literal `true`; leave the key out for false).

### course.md

| Key | Type | Meaning |
|---|---|---|
| `kind` | `course` | |
| `id` | slug | The course id |
| `version` | semver | The content version. It must equal the `version` in `package.json` |
| `title`, `description` | text | |
| `stages`, `lessons`, `steps`, `breakSteps`, `criteria`, `reveals`, `files`, `notTested` | int | How many of each the course holds. The build fails when a count and the content disagree |

The body is exactly 1 `:::map` block.

### stage.md

| Key | Type | Meaning |
|---|---|---|
| `kind` | `stage` | |
| `id` | slug | |
| `order` | int | 1 to n, no gaps |
| `title`, `subject`, `label`, `startText` | text | |
| `repo` | `rookery` or `rookery-ts` | The repo this stage's reference files belong to |

The body is 3 sections, each exactly 1 paragraph: `## Blurb`, `## After this you can`, `## Show your lead`.

### A lesson file

| Key | Type | Required | Meaning |
|---|---|---|---|
| `kind` | `lesson` | yes | |
| `id` | slug | yes | Unique across the course. It is the lesson's URL |
| `order` | int | yes | 1 to n inside the stage, no gaps |
| `title` | text | yes | |
| `badge` | text | yes | The short mark on the flight map: `3`, `L1`, `C12` |
| `badgeSmall` | flag | no | Draw the badge in small type |
| `short` | text | yes | The flight map label |
| `navLabel` | text | no | The lesson nav label, when it differs from `short` |
| `finderLabel` | text | no | The link text in the problem finder |
| `tag` | text | yes | |
| `lede` | inline | yes | |

The body is `## Teach`, `## Steps`, then an optional `## Reference files`, in that order.

### A page file

| Key | Type | Meaning |
|---|---|---|
| `kind` | `page` | |
| `id` | one of `home`, `laws`, `setup`, `exam-maps`, `finder`, `tested`, `about` | Equals the file name |
| `title` | text | Required, except on `setup`, where the key is an error |

`home.md` has 9 more required keys and an empty body: `brand`, `lede` (inline), `ctaStart`, `ctaPath`, `mapTitle`, `mapIntro`, `mapLabel`, `pathTitle`, `pathIntro` (inline). `finder.md` holds 1 paragraph, then 1 `:::finder` block. Every other page body is a list of blocks.

## Body

A body is a list of blocks with 1 or more blank lines between them. A line that starts with `## ` is a section marker. Only the section names above are allowed.

The first line of a block says what it is:

| First line | Block |
|---|---|
| 3 or more backticks, then a kind | fence |
| `:::name` | container |
| `### ` | heading |
| `- ` | unordered list |
| `1. ` | ordered list |
| `\|` | table |
| `> ` | blockquote |
| `Small: ` | small paragraph |
| `Self-check: ` or `Try first: ` | reveal |
| anything else | paragraph |

A paragraph is exactly 1 line. To start a paragraph with text that looks like an opener, escape its first punctuation mark: `\- not a list`, `1\. not a list`, `Check\: not a check`.

## Inline text

| Write | Get |
|---|---|
| `` `code` `` or ``` ``code with a ` in it`` ``` | code, kept as is |
| `**text**` | strong |
| `*text*` | emphasis |
| `[text](target)` | a link |
| `\*` | a literal `*`. The same goes for any punctuation mark |

Strong, emphasis and links hold text and code only. They don't nest. `_` is plain text. A lone `*`, backtick, `[`, `]` or `\` is an error, so write it escaped.

Some text is plain and not inline. It's shown as written, so a `*`, a backtick or a `\` in it stays on the page as that character, with no error. The plain fields are: header values of type text, `###` headings, the text of `Step: `, `Break: ` and `Sub: ` lines, note and diagram titles, a facts term, a weights label and value, map and finder rows, and the text after a docs link.

A link target is one of:

| Target | Goes to |
|---|---|
| `https://...` | The URL. No space, quote, bracket or parenthesis |
| `lesson:<lesson id>` | `/lessons/<lesson id>/` |
| `file:<file id>` | That reference file on its lesson page |
| `page:<page id>` | That page. `page:laws` and `page:setup` go to their sections of the home page |
| `page:<page id>#<anchor>` | An anchor that page declares, or `path`, `rules` or `setup` on `home` |

`http:`, `mailto:`, a relative path and a bare `#anchor` are errors.

## Fences

A fence holds text that is kept byte for byte. Nothing inside it is parsed.

````
```cmd lang="bash"
uv run pytest -q
```
````

The open line is the backticks, a kind, then `name="value"` pairs and flags with 1 space between. The close line is the same backticks alone. Use more backticks than the longest run inside. An empty fence is an error.

A fence that holds as many backticks in a row as its own open line, or more, is an error at its open line. That is what a deleted or mistyped close line looks like, so the fence can't quietly take in the text after it.

The `nonascii` flag is required when the content holds any character outside printable ASCII (U+0020 to U+007E), and is an error when it doesn't. A tab counts as outside. The flag is about the content only: the open line itself follows the rules for prose.

| Kind | Attributes | Where |
|---|---|---|
| `cmd` | `lang` (`bash` or `python`) | `## Teach`, `## Steps`, and inside notes and steps |
| `file` | `id`, `path`, `lang`, and optional `repo`, `label`, `append` | `## Reference files` only |
| `layout` | `title` | `## Teach` |
| `flow` | optional `title` | `## Teach` and page bodies |

A `file` fence:

- `id` is `f-<lesson id>-<n>`, where n is the fence's position in the lesson, from 1.
- `path` is relative: no leading `/` or `~`, no `..`, no backslash.
- `lang` must fit the path: `python` for `.py`, `typescript` for `.ts` and `.mts`, `tsx`, `javascript` for `.js`, `.mjs` and `.cjs`, `json`, `yaml` for `.yaml` and `.yml`, `toml`, `css`, `html`, `markdown` for `.md`, `dockerfile` for `Dockerfile` and `Dockerfile.*`, `bash` for `.sh`, `bicep`, and `text` for anything else.
- `repo` is set only when the file belongs to the other repo than the stage's. Its `path` then starts with that repo's name.
- `label` is the caption, when the caption is more than the path.
- `append` means the code is added to the end of a file an earlier lesson wrote.

## Containers

A container opens with `:::name` and closes with a `:::` line.

**Steps.** One per lesson, in `## Steps`.

```
:::steps
Step: Make the project

Create these files.

File: f-t0-1

Check: `cat tsconfig.json` shows `"strict": true`.

Fix: Look for a missing comma.

Break: Break it on purpose

Check: The test fails.

Fix: Undo the change.
:::
```

- `Step: ` or `Break: ` opens a step. A `Break: ` step is titled `Break it on purpose`, and no other step is.
- A step may hold paragraphs, `cmd` fences, reveals, notes, `File: <file id>` lines and `Sub: <label>` lines.
- `Check: ` comes exactly once per step.
- `Fix: ` comes exactly once and is the step's last line.
- Each `file` fence in the lesson is named by exactly 1 `File: ` line.

**Note.** `:::note title="Pro tip"`, with an optional `warn` or `pause` flag. It holds 1 paragraph, then at most 1 `cmd` fence.

**Facts.** `:::facts`, then 1 row per line: `Term :: text`. A row whose term is exactly `Not tested` is marked on the page and counted.

**Criteria.** `:::criteria`, then 1 box per line: `- text`. At most 1 per lesson, in `## Steps`.

**Docs.** `:::docs`, then 1 row per line: `- [text](https://...)`, with optional plain text after the link.

**Weights.** `:::weights`, then 1 bar per line: `label | bar | value`. `bar` is a whole number from 0 to 100.

**Map** (`course.md` only). `:::map`, then 1 row per line: `Row: <title> | <stage id>, <stage id>`. Every stage sits in exactly 1 row.

**Finder** (`finder.md` only). `:::finder`, then `Situation: <text>` lines, each followed by 1 or more `Hit: <lesson id> | <title> | <blurb>` lines.

## Other blocks

**Heading.** `### Text`. On a page file it may end with an anchor: `### AWS: AIP-C01 {#exam-aws}`.

**Lists.** Consecutive `- ` lines, or consecutive `1. `, `2. ` lines numbered from 1. Flat only.

**Table.**

```
| Head A | Head B |
|---|---|
|= A group row that spans every column |
| cell | cell |
```

Every body row has the header's cell count. A cell may be empty. Write a literal `|` in a cell as `\|`.

**Reveal.** 2 lines: `Self-check: question` or `Try first: question`, then `Answer: answer`.

**Blockquote.** `> text`, 1 line.

**Small paragraph.** `Small: text`.

## Where each block may go

| Place | Blocks |
|---|---|
| `## Teach` | paragraph, small, heading, lists, facts, docs, table, note, weights, blockquote, `cmd`, `layout`, `flow`, reveal |
| `## Steps` | paragraph, small, heading, lists, note, reveal, `cmd`, exactly 1 steps, at most 1 criteria |
| Inside a step | paragraph, `cmd`, reveal, note, and the `File: `, `Sub: `, `Check: ` and `Fix: ` lines |
| Inside a note | 1 paragraph, then at most 1 `cmd` |
| `## Reference files` | `file` |
| A page body | paragraph, small, heading, lists, table, note, blockquote, `flow`, facts, docs |
| A stage section | 1 paragraph |

## Ids

| Thing | Id |
|---|---|
| Lesson | Its `id`: `setup`, `m1`, `c12` |
| Step n of lesson K | `K-sn`, n from 1 |
| Criterion n of lesson K | `K-cn`, n from 1 |
| Reference file | `f-K-n`, n from 1 in file order |

Step and criterion ids come from position, and a student's saved progress is a list of these ids. Inserting, removing or moving a step or a criterion in the middle of a lesson shifts the ids after it, so saved ticks land on the wrong boxes. The validator can't see that. When you make such a change, bump the course `version` (and `package.json` with it) and add a line to `CHANGELOG.md`.

## Hidden characters

Prose, header values and inline code may not hold a control character, a format character such as a zero-width space, a line or paragraph separator, a private-use or unassigned code point, or any space other than the plain one. A fence's content may, with the `nonascii` flag. The values on a fence's opening line, such as a `title`, a `path` or a `label`, may not.

Visible characters outside ASCII, such as `·`, `★` and `ñ`, are fine anywhere.

## What the build checks

`loadCourse()` runs 4 passes and stops after the first that finds a fault. Each pass reports every fault it finds.

A fault names its line wherever the fault sits on one. A few faults belong to the file as a whole and come with no line: a missing key or section, an `order` or a name that doesn't fit (V2), a stage or lesson id used twice (V3), a stage the map never lists (V23), a wrong count (V28) and the version (V30).

| Pass | Rules | Checks |
|---|---|---|
| 1. Layout | V1, V29 | Every path is allowed, and nothing is missing |
| 2. Text | V26, V27 | Hidden characters, tabs, trailing spaces, CRs, a byte order mark, the final newline |
| 3. Parsers | the grammar on this page | 1 error per broken file |
| 4. Course | V2 to V25, V28, V30 | Everything that needs the whole course |

The rules of pass 4:

| Rule | Check |
|---|---|
| V2 | Stage and lesson `order` values run 1 to n. Folder and file names match the ids |
| V3 | Stage ids, lesson ids and file ids are unique |
| V4 | A file id is `f-<lesson id>-<n>`, by position |
| V5 | A lesson has exactly 1 steps block with 1 or more steps, and at most 1 criteria block |
| V6 | A step has a title, exactly 1 `Check: ` and a `Fix: ` |
| V7 | A `Break: ` step is titled `Break it on purpose`, and a `Step: ` isn't |
| V8 | A `File: ` line names a file fence in the same lesson |
| V9 | A file fence is named by exactly 1 `File: ` line |
| V10, V11, V12 | `lesson:`, `file:` and `page:` links point at things that exist |
| V13 | An `https` link matches the grammar |
| V14 | A `cmd` fence's `lang` is `bash` or `python` |
| V15 | A file's `lang` fits its `path` |
| V16 | A file's `path` is relative and plain |
| V17 | A file in the other repo has a path that starts with that repo's name |
| V18 | An `append` file's path was written by an earlier file in the same repo |
| V19 | A table has a body row, and every row has the header's cell count |
| V20 | A note has a known variant and a title |
| V21 | Facts, criteria, docs, weights, finder and map blocks have 1 or more rows |
| V22 | A weights bar is a whole number from 0 to 100 |
| V23 | The map lists every stage exactly once |
| V24 | A finder hit names a lesson that has a `finderLabel` |
| V25 | Heading anchors are slugs, unique on their page |
| V28 | The 8 counts in `course.md` equal the content |
| V30 | The course `version` equals the `package.json` version |

The build loads the whole course, so `npm run build` fails on any of these faults.
