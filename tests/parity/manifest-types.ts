/**
 * The shape of `manifest.json`. It holds hashes, titles and link targets,
 * never lesson prose. Types only: the 2 builders share no code, so a fault in
 * one can't hide in the other.
 */

/** The source page the manifest was made from. */
export interface ManifestSource { readonly name: string; readonly sha256: string; readonly bytes: number }

export interface ManifestTotals {
  readonly stages: number;
  readonly lessons: number;
  readonly steps: number;
  readonly breakSteps: number;
  readonly criteria: number;
  readonly reveals: number;
  readonly files: number;
  readonly notTested: number;
  readonly commands: number;
  readonly httpsLinks: number;
  readonly courseLinks: number;
  readonly fileRefs: number;
}

/** `items` holds 1 entry per step item, `fix` the hash of the "If it fails" text. */
export interface ManifestStep { readonly id: string; readonly title: string; readonly breakIt: boolean; readonly items: readonly string[]; readonly fix: string }

/** A reference file. `sha256` is over the exact code bytes, and `bytes` is their count. */
export interface ManifestFile {
  readonly id: string;
  readonly repo: string;
  readonly path: string;
  readonly label: string | null;
  readonly append: boolean;
  readonly bytes: number;
  readonly sha256: string;
}

/** A block entry is `<kind>:<hash>`. `links` lists every link target in document order. */
export interface ManifestLesson {
  readonly id: string;
  readonly stageId: string;
  readonly title: string;
  readonly badge: string;
  readonly tag: string;
  readonly header: string;
  readonly teach: readonly string[];
  readonly stepsColumn: readonly string[];
  readonly steps: readonly ManifestStep[];
  readonly criteria: readonly string[];
  readonly links: readonly string[];
  readonly files: readonly ManifestFile[];
}

export interface ManifestStage { readonly id: string; readonly hash: string }

export interface ManifestPages {
  readonly home: string;
  readonly laws: readonly string[];
  readonly setup: readonly string[];
  readonly "exam-maps": readonly string[];
  readonly finder: string;
  readonly tested: readonly string[];
  readonly about: readonly string[];
}

/** A place where the site's wording differs from the source page on purpose. */
export interface ManifestException { readonly id: string; readonly page: string; readonly block: number }

export interface Manifest {
  readonly formatVersion: 1;
  readonly source: ManifestSource;
  readonly totals: ManifestTotals;
  readonly lessons: readonly ManifestLesson[];
  readonly stages: readonly ManifestStage[];
  readonly pages: ManifestPages;
  readonly map: string;
  readonly hero: string;
  readonly exceptions: readonly ManifestException[];
}

/** What the content files alone can give: everything but the source page's own hash and the hero's. */
export type ContentManifest = Omit<Manifest, "source" | "hero">;
