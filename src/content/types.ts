export type RepoName = "rookery" | "rookery-ts";
export type PageId = "home" | "laws" | "setup" | "exam-maps" | "finder" | "tested" | "about";
export type CommandLang = "bash" | "python";
export type FileLang =
  | "python" | "typescript" | "tsx" | "javascript" | "json" | "yaml" | "toml"
  | "css" | "html" | "markdown" | "dockerfile" | "bash" | "bicep" | "text";

export interface TextInline { readonly kind: "text"; readonly text: string }
export interface CodeInline { readonly kind: "code"; readonly text: string }
export type InlineLeaf = TextInline | CodeInline;
export interface StrongInline { readonly kind: "strong"; readonly children: readonly InlineLeaf[] }
export interface EmInline { readonly kind: "em"; readonly children: readonly InlineLeaf[] }
export interface LinkInline { readonly kind: "link"; readonly target: LinkTarget; readonly children: readonly InlineLeaf[] }
export type Inline = InlineLeaf | StrongInline | EmInline | LinkInline;
export type InlineText = readonly Inline[];

export type LinkTarget =
  | { readonly kind: "https"; readonly url: string }
  | { readonly kind: "lesson"; readonly lessonId: string }
  | { readonly kind: "file"; readonly fileId: string }
  | { readonly kind: "page"; readonly pageId: PageId; readonly anchor: string | null };

/** Every block knows the file line it starts on, for error messages. */
interface At { readonly line: number }

export interface ParagraphBlock extends At { readonly kind: "paragraph"; readonly text: InlineText }
export interface SmallBlock extends At { readonly kind: "small"; readonly text: InlineText }
export interface HeadingBlock extends At { readonly kind: "heading"; readonly text: string; readonly anchor: string | null }
export interface ListBlock extends At { readonly kind: "list"; readonly ordered: boolean; readonly items: readonly InlineText[] }
export interface DocsBlock extends At { readonly kind: "docs"; readonly items: readonly { readonly link: LinkInline; readonly after: string }[] }
export interface TableRow { readonly kind: "row"; readonly cells: readonly InlineText[] }
export interface TableGroupRow { readonly kind: "group"; readonly text: InlineText }
/** A head cell may be an empty list: 4 source tables have an empty first header cell. */
export interface TableBlock extends At { readonly kind: "table"; readonly head: readonly InlineText[]; readonly rows: readonly (TableRow | TableGroupRow)[] }
export interface CommandBlock extends At { readonly kind: "command"; readonly lang: CommandLang; readonly code: string }
export interface NoteBlock extends At { readonly kind: "note"; readonly variant: "plain" | "warn" | "pause"; readonly title: string; readonly text: InlineText; readonly command: CommandBlock | null }
export type FactKind = "build" | "test" | "not-tested" | "other";   // from the exact term: Build, Test, Not tested, anything else
export interface FactsBlock extends At { readonly kind: "facts"; readonly rows: readonly { readonly term: string; readonly kind: FactKind; readonly text: InlineText }[] }
export interface RevealBlock extends At { readonly kind: "reveal"; readonly variant: "self-check" | "try-first"; readonly question: InlineText; readonly answer: InlineText }
export interface DiagramBlock extends At { readonly kind: "diagram"; readonly variant: "layout" | "flow"; readonly title: string | null; readonly code: string }
export interface CriteriaBlock extends At { readonly kind: "criteria"; readonly items: readonly { readonly id: string; readonly text: InlineText }[] }
export interface WeightsBlock extends At { readonly kind: "weights"; readonly rows: readonly { readonly label: string; readonly bar: number; readonly value: string }[] }
export interface QuoteBlock extends At { readonly kind: "quote"; readonly text: InlineText }

export interface FileRefItem extends At { readonly kind: "file-ref"; readonly fileId: string }
export interface SubLabelItem extends At { readonly kind: "sub-label"; readonly text: string }
export interface CheckItem extends At { readonly kind: "check"; readonly text: InlineText }
export type StepItem = ParagraphBlock | CommandBlock | RevealBlock | NoteBlock | FileRefItem | SubLabelItem | CheckItem;
export interface Step extends At {
  readonly id: string;            // K-sN
  readonly title: string;
  readonly breakIt: boolean;
  readonly items: readonly StepItem[];   // holds exactly 1 CheckItem
  readonly fix: InlineText;
}
export interface StepsBlock extends At { readonly kind: "steps"; readonly steps: readonly Step[] }

export type Block =
  | ParagraphBlock | SmallBlock | HeadingBlock | ListBlock | DocsBlock | TableBlock | NoteBlock | FactsBlock
  | RevealBlock | CommandBlock | DiagramBlock | CriteriaBlock | WeightsBlock | QuoteBlock | StepsBlock;

export interface ReferenceFile extends At {
  readonly id: string;            // f-K-N
  readonly path: string;          // as the caption shows it
  readonly label: string | null;
  readonly lang: FileLang;
  readonly repo: RepoName;        // the fence's repo, else the stage's
  readonly append: boolean;
  readonly code: string;
}

export interface Lesson {
  readonly id: string;
  readonly stageId: string;
  readonly order: number;
  readonly title: string;
  readonly badge: string;
  readonly badgeSmall: boolean;
  readonly short: string;
  readonly navLabel: string;      // header navLabel, else short
  readonly finderLabel: string | null;
  readonly tag: string;
  readonly lede: InlineText;
  readonly teach: readonly Block[];
  readonly steps: readonly Block[];       // the steps column, in order
  readonly files: readonly ReferenceFile[];
  readonly file: string;          // content path, for errors
}

export interface Stage {
  readonly id: string;
  readonly order: number;
  readonly title: string;
  readonly subject: string;
  readonly label: string;
  readonly repo: RepoName;
  readonly startText: string;
  readonly blurb: InlineText;
  readonly afterThis: InlineText;
  readonly showYourLead: InlineText;
  readonly lessons: readonly Lesson[];
  readonly file: string;          // content path of stage.md, for errors
}

export interface MapRow { readonly title: string; readonly stageIds: readonly string[] }
export interface FinderHit { readonly lessonId: string; readonly title: string; readonly blurb: string }
export interface FinderSituation { readonly text: string; readonly hits: readonly FinderHit[] }

export interface HomePage { readonly file: string; readonly title: string; readonly brand: string; readonly lede: InlineText; readonly ctaStart: string; readonly ctaPath: string; readonly mapTitle: string; readonly mapIntro: string; readonly mapLabel: string; readonly pathTitle: string; readonly pathIntro: InlineText }
/** `title` is null on the setup page only (2.3). */
export interface ContentPage { readonly file: string; readonly id: Exclude<PageId, "home" | "finder">; readonly title: string | null; readonly blocks: readonly Block[] }
export interface FinderPage { readonly file: string; readonly title: string; readonly intro: InlineText; readonly situations: readonly FinderSituation[] }

export interface CourseCounts { readonly stages: number; readonly lessons: number; readonly steps: number; readonly breakSteps: number; readonly criteria: number; readonly reveals: number; readonly files: number; readonly notTested: number }

/** The row of the table in 2.7 that applies to a run of blocks. */
export type BlockSection = "teach" | "steps" | "step" | "note" | "page" | "stage";
/** `lessonId` is null outside a lesson. Step ids `K-sN` and criterion ids `K-cN` are built from it. */
export interface BlockContext { readonly section: BlockSection; readonly lessonId: string | null }

/** One content file as read from disk, before any parsing. `fenceLines` holds the 1-based numbers of every line inside a fence, its open and close lines included. */
export interface SourceFile { readonly file: string; readonly text: string; readonly lines: readonly string[]; readonly fenceLines: ReadonlySet<number> }

export interface Course {
  readonly file: string;          // content/course.md
  readonly id: string;
  readonly version: string;
  readonly title: string;
  readonly description: string;
  readonly expected: CourseCounts;
  readonly mapRows: readonly MapRow[];
  readonly stages: readonly Stage[];
  readonly home: HomePage;
  readonly pages: Readonly<Record<Exclude<PageId, "home" | "finder">, ContentPage>>;
  readonly finder: FinderPage;
}
