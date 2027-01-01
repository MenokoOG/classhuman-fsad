import type { ContentManifest, Manifest, ManifestLesson } from "./manifest-types";

type Comparable = ContentManifest & Partial<Pick<Manifest, "source" | "hero">>;

const show = (value: unknown): string => (value === undefined ? "nothing" : JSON.stringify(value));

/**
 * Every place 2 manifests differ, in plain words. A difference in a lesson
 * names the lesson, the block's place in its list (from 1) and the block's
 * kind. `source` and `hero` are compared only when both sides have them.
 *
 * @param names what to call each side in the messages, such as "the manifest" and "the content".
 */
export function manifestDifferences(want: Comparable, got: Comparable, names: readonly [string, string] = ["the manifest", "the content"]): string[] {
  const found: string[] = [];
  const differ = (where: string, a: unknown, b: unknown): void => {
    if (JSON.stringify(a) !== JSON.stringify(b)) found.push(`${where}: ${names[0]} has ${show(a)}, ${names[1]} has ${show(b)}`);
  };
  /** Compare 2 lists place by place. An entry of the form `kind:hash` is named by its kind. */
  const list = (where: string, what: string, a: readonly unknown[], b: readonly unknown[]): void => {
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      const kind = [a[index], b[index]].map((entry) => (typeof entry === "string" && entry.includes(":") ? entry.slice(0, entry.indexOf(":")) : null)).find(Boolean);
      differ(`${where}, ${what} ${index + 1}${kind ? ` (${kind})` : ""}`, a[index], b[index]);
    }
  };
  const fields = (where: string, a: object, b: object): void => {
    const [left, right] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
    for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) differ(`${where}, ${key}`, left[key], right[key]);
  };
  const lesson = (a: ManifestLesson, b: ManifestLesson): void => {
    const where = `lesson ${a.id}`;
    for (const key of ["stageId", "title", "badge", "tag", "header"] as const) differ(`${where}, ${key}`, a[key], b[key]);
    list(where, "teach block", a.teach, b.teach);
    list(where, "steps column block", a.stepsColumn, b.stepsColumn);
    list(where, "criterion", a.criteria, b.criteria);
    list(where, "link", a.links, b.links);
    differ(`${where}, step ids`, a.steps.map((step) => step.id), b.steps.map((step) => step.id));
    a.steps.forEach((step, index) => {
      const other = b.steps[index];
      if (!other || other.id !== step.id) return;
      differ(`${where}, step ${step.id}, title`, step.title, other.title);
      differ(`${where}, step ${step.id}, breakIt`, step.breakIt, other.breakIt);
      list(`${where}, step ${step.id}`, "item", step.items, other.items);
      differ(`${where}, step ${step.id}, fix`, step.fix, other.fix);
    });
    differ(`${where}, file ids`, a.files.map((file) => file.id), b.files.map((file) => file.id));
    a.files.forEach((file, index) => {
      const other = b.files[index];
      if (other && other.id === file.id) fields(`${where}, file ${file.id}`, file, other);
    });
  };

  differ("formatVersion", want.formatVersion, got.formatVersion);
  if (want.source && got.source) fields("source", want.source, got.source);
  fields("totals", want.totals, got.totals);
  differ("lesson ids", want.lessons.map((each) => each.id), got.lessons.map((each) => each.id));
  for (const each of want.lessons) {
    const other = got.lessons.find((candidate) => candidate.id === each.id);
    if (other) lesson(each, other);
  }
  list("stages", "stage", want.stages, got.stages);
  for (const id of ["laws", "setup", "exam-maps", "tested", "about"] as const) list(`page ${id}`, "block", want.pages[id], got.pages[id]);
  differ("page home", want.pages.home, got.pages.home);
  differ("page finder", want.pages.finder, got.pages.finder);
  differ("map", want.map, got.map);
  if (want.hero !== undefined && got.hero !== undefined) differ("hero", want.hero, got.hero);
  differ("exceptions", want.exceptions, got.exceptions);
  return found;
}
