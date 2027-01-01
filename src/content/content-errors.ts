/** A fault in one content file. The message form `file:line:` is what editors and CI logs link. */
export class ContentError extends Error {
  override readonly name = "ContentError";
  /** Path from the repo root, for example content/stages/01-wake-the-rookery/lessons/m1.md. */
  readonly file: string;
  /** 1-based line in that file. 0 when the fault is the file as a whole. */
  readonly line: number;
  /** Header key, block kind or rule id, for example "lede", "steps", "V9". */
  readonly field: string;
  readonly detail: string;
  constructor(file: string, line: number, field: string, detail: string) {
    super(line > 0 ? `${file}:${line}: ${field}: ${detail}` : `${file}: ${field}: ${detail}`);
    this.file = file;
    this.line = line;
    this.field = field;
    this.detail = detail;
  }
}

/** Every fault of one validation pass. Thrown by loadCourse. */
export class ContentErrors extends Error {
  override readonly name = "ContentErrors";
  readonly errors: readonly ContentError[];
  constructor(errors: readonly ContentError[]) {
    super(errors.map((error) => error.message).join("\n"));
    this.errors = errors;
  }
}

export type ContentKind = "stage" | "lesson" | "file";

/** Thrown by the courseIndex lookups. */
export class NotFoundError extends Error {
  override readonly name = "NotFoundError";
  readonly kind: ContentKind;
  readonly id: string;
  constructor(kind: ContentKind, id: string) {
    super(`No ${kind} with id "${id}"`);
    this.kind = kind;
    this.id = id;
  }
}
