import type { Block, Course, Lesson, ReferenceFile, RepoName, Stage, Step, StepItem } from "@/content/types";

/** What a test says about one step: its items in order, as short texts. */
export interface StepSpec {
  readonly breakIt?: boolean;
  /** `$ text` is a bash fence, `py text` a Python fence, `file id` a reference file, `note text` a note with a command, `check text` the check. Anything else is a paragraph. */
  readonly items: readonly string[];
}

export interface LessonSpec {
  readonly id: string;
  readonly steps: readonly StepSpec[];
  readonly files?: readonly (Partial<ReferenceFile> & Pick<ReferenceFile, "id" | "path">)[];
  /** Blocks of the steps column that sit outside the steps container. */
  readonly around?: readonly Block[];
  readonly teach?: readonly Block[];
}

const LINE = 1;

/** A check's inline text: `pytest says |4 passed|` puts the text between bars in a code span. */
function checkText(text: string): StepItem {
  const nodes = text.split("|").map((part, index) => (index % 2 === 1 ? { kind: "code" as const, text: part } : { kind: "text" as const, text: part })).filter((node) => node.text !== "");
  return { kind: "check", line: LINE, text: nodes };
}

function item(text: string): StepItem {
  if (text.startsWith("$ ")) return { kind: "command", lang: "bash", code: text.slice(2), line: LINE };
  if (text.startsWith("py ")) return { kind: "command", lang: "python", code: text.slice(3), line: LINE };
  if (text.startsWith("file ")) return { kind: "file-ref", fileId: text.slice(5), line: LINE };
  if (text.startsWith("note ")) return { kind: "note", variant: "plain", title: "Pro tip", text: [], command: { kind: "command", lang: "bash", code: text.slice(5), line: LINE }, line: LINE };
  if (text.startsWith("check ")) return checkText(text.slice(6));
  return { kind: "paragraph", text: [{ kind: "text", text }], line: LINE };
}

function lesson(spec: LessonSpec, stage: { id: string; repo: RepoName }, order: number): Lesson {
  const steps: Step[] = spec.steps.map((step, index) => ({
    id: `${spec.id}-s${index + 1}`,
    title: step.breakIt ? "Break it on purpose" : `Step ${index + 1}`,
    breakIt: step.breakIt ?? false,
    items: step.items.some((text) => text.startsWith("check ")) ? step.items.map(item) : [...step.items.map(item), checkText("It works.")],
    fix: [],
    line: LINE,
  }));
  const files: ReferenceFile[] = (spec.files ?? []).map((file) => ({ label: null, lang: "text", repo: stage.repo, append: false, code: `${file.id}\n`, line: LINE, ...file }));
  return {
    id: spec.id, stageId: stage.id, order, title: spec.id, badge: "1", badgeSmall: false, short: spec.id, navLabel: spec.id, finderLabel: null, tag: "tag", lede: [],
    teach: spec.teach ?? [],
    steps: [...(spec.around ?? []), { kind: "steps", steps, line: LINE }],
    files,
    file: `content/${spec.id}.md`,
  };
}

/** A paragraph block with plain text. */
export const paragraph = (text: string): Block => ({ kind: "paragraph", text: [{ kind: "text", text }], line: LINE });

/**
 * A course just big enough for the rebuild: stages with a repo and lessons
 * with steps and files. The pages a rebuild never reads are left empty,
 * except the tested page, which states the 2 totals.
 */
export function tinyCourse(stages: readonly { readonly repo: RepoName; readonly lessons: readonly LessonSpec[] }[], tested: readonly string[] = []): Course {
  const built: Stage[] = stages.map((stage, index) => {
    const id = `stage-${index + 1}`;
    return {
      id, order: index + 1, title: id, subject: "", label: "", repo: stage.repo, startText: "", blurb: [], afterThis: [], showYourLead: [],
      lessons: stage.lessons.map((spec, order) => lesson(spec, { id, repo: stage.repo }, order + 1)),
      file: `content/${id}.md`,
    };
  });
  const page = (id: "laws" | "setup" | "exam-maps" | "tested" | "about", blocks: readonly Block[] = []) => ({ file: `content/pages/${id}.md`, id, title: id, blocks });
  return {
    file: "content/course.md", id: "tiny", version: "1.0.0", title: "Tiny", description: "",
    expected: { stages: 0, lessons: 0, steps: 0, breakSteps: 0, criteria: 0, reveals: 0, files: 0, notTested: 0 },
    mapRows: [], stages: built,
    home: { file: "content/pages/home.md", title: "", brand: "", lede: [], ctaStart: "", ctaPath: "", mapTitle: "", mapIntro: "", mapLabel: "", pathTitle: "", pathIntro: [] },
    pages: { laws: page("laws"), setup: page("setup"), "exam-maps": page("exam-maps"), tested: page("tested", tested.map(paragraph)), about: page("about") },
    finder: { file: "content/pages/finder.md", title: "", intro: [], situations: [] },
  };
}
