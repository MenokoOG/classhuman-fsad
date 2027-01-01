/** A small, valid course as content files: 2 stages, 3 lessons, 7 pages. One of every block kind and link form. */

const lines = (...text: string[]): string => `${text.join("\n")}\n`;
const FENCE = "```";

const COURSE = lines(
  "---", "kind: course", "id: fsad", "version: 1.0.0", "title: Small course", "description: A small course for tests.",
  "stages: 2", "lessons: 3", "steps: 5", "breakSteps: 1", "criteria: 2", "reveals: 2", "files: 4", "notTested: 1", "---", "",
  ":::map", "Row: Python core | wake-the-rookery", "Row: TypeScript | raise-the-second-nest", ":::",
);

const stage = (id: string, order: number, repo: string): string => lines(
  "---", "kind: stage", `id: ${id}`, `order: ${order}`, `title: Stage ${order}`, "subject: A subject", "label: Required", `repo: ${repo}`, "startText: Start here", "---", "",
  "## Blurb", "", "What this stage is.", "", "## After this you can", "", "Run the project.", "", "## Show your lead", "", "Show [the first lesson](lesson:setup).",
);

const SETUP = lines(
  "---", "kind: lesson", "id: setup", "order: 1", "title: Set up", "badge: 0", "short: Setup", "finderLabel: Set up the project", "tag: Part 1",
  "lede: Make the project. Next is [the first lesson](lesson:m1).", "---", "",
  "## Teach", "",
  "Read [the docs](https://example.com/docs) and [the exam map](page:exam-maps#exam-aws).", "",
  "Small: Versions checked.", "",
  "### Read in the docs", "",
  ":::docs", "- [uv](https://docs.astral.sh/uv/) (course)", ":::", "",
  ":::facts", "Build :: The project.", "Test :: One smoke test.", "Not tested :: The deploy.", ":::", "",
  "| Track | What |", "|---|---|", "|= Group |", "| A | Python |", "",
  ':::note warn title="Careful"', "Read this first.", "", `${FENCE}cmd lang="bash"`, "uv --version", FENCE, ":::", "",
  "Self-check: What does uv do?", "Answer: It manages the project.", "",
  "- one", "- two", "",
  "> A quote.", "",
  ":::weights", "1. Basics | 40 | 40%", ":::", "",
  `${FENCE}layout title="Layout"`, "rookery/", FENCE, "",
  "## Steps", "",
  "### Do", "",
  ":::steps",
  "Step: Make the project", "", `${FENCE}cmd lang="bash"`, "uv init", FENCE, "", "File: f-setup-1", "", "File: f-setup-2", "",
  "Check: pytest says `1 passed`.", "", "Fix: Read the error.", "",
  "Break: Break it on purpose", "", "Try first: What fails?", "Answer: The test.", "", "Check: The test fails.", "", "Fix: Undo the change.",
  ":::", "",
  ":::criteria", "- The test passes.", ":::", "",
  "## Reference files", "",
  `${FENCE}file id="f-setup-1" path="pyproject.toml" lang="toml"`, "[project]", 'name = "rookery"', FENCE, "",
  `${FENCE}file id="f-setup-2" path="rookery-ts/src/index.ts" lang="typescript" repo="rookery-ts"`, "export const x = 1;", FENCE,
);

const M1 = lines(
  "---", "kind: lesson", "id: m1", "order: 2", "title: First module", "badge: 1", "badgeSmall: true", "short: Module", "navLabel: Module one", "finderLabel: The first module", "tag: Part 1",
  "lede: Build on `setup`.", "---", "",
  "## Teach", "",
  "See [the project file](file:f-setup-1) and [this lesson's file](file:f-m1-1).", "",
  "## Steps", "",
  ":::steps",
  "Step: Add a setting", "", "File: f-m1-1", "", "Check: pytest reports `4 passed`.", "", "Fix: Read the error.", "",
  "Step: Run everything", "", "Check: pytest says `5 passed, 1 skipped`.", "", "Fix: Read the error.",
  ":::", "",
  ":::criteria", "- All tests pass.", ":::", "",
  "## Reference files", "",
  `${FENCE}file id="f-m1-1" path="pyproject.toml" lang="toml" label="pyproject.toml (add at the end)" append`, "[tool.pytest]", FENCE,
);

const T0 = lines(
  "---", "kind: lesson", "id: t0", "order: 1", "title: TypeScript setup", "badge: B0", "short: TS setup", "tag: Part 1 · Track B",
  "lede: A second project.", "---", "",
  "## Teach", "", "A paragraph.", "",
  "## Steps", "",
  ":::steps", "Step: Smoke test", "", "File: f-t0-1", "", "Check: vitest reports `1 passed` and you are on the `build` branch.", "", "Fix: Fix it.", ":::", "",
  "## Reference files", "",
  `${FENCE}file id="f-t0-1" path="package.json" lang="json"`, "{}", FENCE,
);

const page = (id: string, title: string | null, ...body: string[]): string =>
  lines("---", "kind: page", `id: ${id}`, ...(title === null ? [] : [`title: ${title}`]), "---", "", ...body);

const HOME = lines(
  "---", "kind: page", "id: home", "title: Small course", "brand: A brand", "lede: Start with [setup](lesson:setup).", "ctaStart: Start", "ctaPath: See the path",
  "mapTitle: Flight map", "mapIntro: 3 lessons.", "mapLabel: Course map", "pathTitle: Your path", "pathIntro: See [the path](page:home#path).", "---",
);

/** Every content file of the small course, keyed by its path from the repo root. A fresh object on each call. */
export function smallCourseFiles(): Record<string, string> {
  return {
    "content/course.md": COURSE,
    "content/stages/01-wake-the-rookery/stage.md": stage("wake-the-rookery", 1, "rookery"),
    "content/stages/01-wake-the-rookery/lessons/setup.md": SETUP,
    "content/stages/01-wake-the-rookery/lessons/m1.md": M1,
    "content/stages/02-raise-the-second-nest/stage.md": stage("raise-the-second-nest", 2, "rookery-ts"),
    "content/stages/02-raise-the-second-nest/lessons/t0.md": T0,
    "content/pages/home.md": HOME,
    "content/pages/laws.md": page("laws", "Five rules", "The rules.", "", "1. One", "2. Two"),
    "content/pages/setup.md": page("setup", null, "### Before you start", "", "Read [the rules](page:laws)."),
    "content/pages/exam-maps.md": page("exam-maps", "Exam maps", "### AWS {#exam-aws}", "", "| Domain | Lessons |", "|---|---|", "| 1 | w1 |"),
    "content/pages/finder.md": page("finder", "Find a topic", "Pick a situation.", "", ":::finder", "Situation: I am new", "Hit: setup | Set up | Start here.", "Hit: m1 | First module | Then this.", ":::"),
    "content/pages/tested.md": page("tested", "What was tested", "All of it ran. See [about](page:about), [finder](page:finder), [tested](page:tested) and [setup](page:setup)."),
    "content/pages/about.md": page("about", "About", "Copyright.", "", ':::note title="License"', "Apache-2.0.", ":::"),
  };
}
