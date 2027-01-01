// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { BlockList } from "@/components/content/block-list";
import { LessonBody } from "@/components/content/lesson-body";
import { LessonHeader } from "@/components/content/lesson-header";
import { ReferenceFiles } from "@/components/content/reference-files";
import { StageCard } from "@/components/content/stage-card";
import { courseIndex } from "@/content/course-index";
import { loadCourse } from "@/content/load-course";
import { toProgressIndex } from "@/content/to-progress-index";
import { courseLessons, lessonSteps, placedBlocks, placedTexts } from "@/content/walk-course";
import type { Block, Lesson } from "@/content/types";
import { dom, markup } from "./support/render-content";
import { contentShown, contentWords, pageShown, pageWords } from "./support/shown-text";

/** The real course, read from content/ the way the build reads it. */
const course = loadCourse();
const index = toProgressIndex(course);
const lessons = courseLessons(course);
const { getLesson } = courseIndex(course);

const lessonPage = (lesson: Lesson): string =>
  markup(
    <>
      <LessonHeader lesson={lesson} />
      <LessonBody lesson={lesson} />
      <ReferenceFiles lesson={lesson} />
    </>,
    index,
  );

/**
 * Every lesson of the course, rendered and read into elements once, before any test starts.
 * Highlighting 247 files takes a few seconds, and so does reading 65 pages, so no test does either again.
 */
const pages = new Map(
  lessons.map((lesson) => {
    const host = document.createElement("div");
    host.innerHTML = lessonPage(lesson);
    return [lesson.id, host] as const;
  }),
);
const whole = document.createElement("div");
whole.append(...pages.values());
const count = (selector: string): number => whole.querySelectorAll(selector).length;
const kindCount = (kind: Block["kind"]): number => placedBlocks(course).filter((placed) => placed.lesson !== null && placed.block.kind === kind).length;
const page = (id: string): HTMLElement => {
  const host = pages.get(id);
  if (!host) throw new Error(`no lesson ${id} was rendered`);
  return host;
};
/** One element in a holder of its own, for a reader that takes a holder's children. */
const wrap = (element: Element): Element => {
  const holder = document.createElement("div");
  holder.append(element.cloneNode(true));
  return holder;
};
/** The outside links the content files hold, in the files the test names. */
const outsideLinks = (inFile: (file: string) => boolean): string[] =>
  placedTexts(course)
    .filter((placed) => inFile(placed.file))
    .flatMap((placed) => placed.text.flatMap((node) => (node.kind === "link" && node.target.kind === "https" ? [node.target.url] : [])));

describe("every lesson of the real course, rendered", () => {
  it("is all 65 lessons, each with 1 h1 that has no attributes", () => {
    expect(pages.size).toBe(65);
    expect(count("h1")).toBe(65);
    expect([...whole.querySelectorAll("h1")].every((title) => title.attributes.length === 0)).toBe(true);
    expect([...whole.querySelectorAll("h1")].map((title) => title.textContent)).toEqual(lessons.map((lesson) => lesson.title));
  });

  it("shows every step, criterion, reveal and reference file the course counts", () => {
    expect(count("ol.step-list > li.step")).toBe(course.expected.steps);
    expect(count("label.step-box input[type=checkbox]")).toBe(course.expected.steps);
    expect(count("ul.criteria label.criterion-box input[type=checkbox]")).toBe(course.expected.criteria);
    expect(count("details.reveal")).toBe(course.expected.reveals);
    expect(count("section.reference-files figure.code-box[id]")).toBe(course.expected.files);
    expect(count("dl.facts .fact-not-tested")).toBe(course.expected.notTested);
    expect(count("label.lesson-done-box input")).toBe(65);
  });

  it("renders every block of every kind the lessons hold", () => {
    expect(count("table.data-table")).toBe(kindCount("table"));
    expect(count("div.note")).toBe(kindCount("note"));
    expect(count("dl.facts")).toBe(kindCount("facts"));
    expect(count("ul.docs")).toBe(kindCount("docs"));
    expect(count("ul.weights")).toBe(kindCount("weights"));
    expect(count("figure.diagram")).toBe(kindCount("diagram"));
    expect(count("figure.code-box.command")).toBe(kindCount("command"));
    expect(count(".block-heading")).toBe(kindCount("heading"));
    expect(count(".block-items")).toBe(kindCount("list"));
    expect(count("p.small")).toBe(kindCount("small"));
    expect(count("ol.step-list")).toBe(65);
    expect(count("ul.criteria")).toBe(kindCount("criteria"));
  });

  it("shows every word, code span, link and command of every lesson as the content files hold it, in order", () => {
    let shown = 0;
    for (const lesson of lessons) {
      const host = page(lesson.id);
      const labels = new Map(lesson.files.map((file) => [file.id, file.label ?? file.path]));
      const teach = host.querySelector(".lesson-cols > .teach");
      const steps = host.querySelector(".lesson-cols > .steps");
      if (!teach || !steps) throw new Error(`${lesson.id} has no teach or steps column`);
      const [lede, ...rest] = [...teach.children];
      expect(lede?.className, lesson.id).toBe("lede");
      expect(pageWords(lede as Element), lesson.id).toBe(contentWords(lesson.lede, lesson.id));
      const rendered = [...rest.flatMap((each) => pageShown(wrap(each))), ...pageShown(steps)];
      expect(rendered, lesson.id).toEqual([...contentShown(lesson.teach, lesson.id, labels), ...contentShown(lesson.steps, lesson.id, labels)]);
      expect(host.querySelector(".lesson-tag")?.textContent, lesson.id).toBe(lesson.tag);
      expect(host.querySelector(".lesson-badge")?.textContent, lesson.id).toBe(lesson.badge);
      shown += rendered.length;
    }
    // Every step, criterion and reveal is in the compare, and so is every command and diagram.
    expect(shown).toBeGreaterThan(course.expected.steps * 3 + course.expected.criteria + course.expected.reveals);
    const kinds = lessons.flatMap((lesson) => [...contentShown(lesson.teach, lesson.id), ...contentShown(lesson.steps.filter((block) => block.kind !== "steps"), lesson.id)]).map(([kind]) => kind);
    expect(kinds.filter((kind) => kind === "diagram")).toHaveLength(kindCount("diagram"));
  });

  it("keeps every command and diagram byte for byte", () => {
    const blocks = placedBlocks(course).filter((placed) => placed.lesson !== null);
    const commands = blocks.flatMap((placed) => (placed.block.kind === "command" ? [placed.block.code] : []));
    const diagrams = blocks.flatMap((placed) => (placed.block.kind === "diagram" ? [placed.block.code] : []));
    expect([...whole.querySelectorAll("figure.code-box.command pre code")].map((code) => code.textContent)).toEqual(commands);
    expect([...whole.querySelectorAll("figure.diagram pre code")].map((code) => code.textContent)).toEqual(diagrams);
    expect(commands.length).toBeGreaterThan(300);
    expect(diagrams.length).toBeGreaterThan(60);
  });

  it("writes every outside link with rel noopener noreferrer and no target, and no other link with either", () => {
    const lessonFiles = new Set(lessons.map((lesson) => lesson.file));
    const written = outsideLinks((file) => lessonFiles.has(file));
    const outside = [...whole.querySelectorAll("a[href^='https://']")];
    expect(outside.map((link) => link.getAttribute("href"))).toEqual(written);
    expect(written.length).toBeGreaterThan(100);
    expect(outside.every((link) => link.getAttribute("rel") === "noopener noreferrer")).toBe(true);
    expect(count("a[target]")).toBe(0);
    expect(count("a[rel]")).toBe(outside.length);
  });

  it("gives every box, step and file an id that is unique on its page, and the ids progress saves", () => {
    for (const lesson of lessons) {
      const host = page(lesson.id);
      const ids = [...host.querySelectorAll("[id]")].map((each) => each.id);
      expect(new Set(ids).size, lesson.id).toBe(ids.length);
      const entry = index.lessons.find((each) => each.id === lesson.id);
      expect([...host.querySelectorAll("label.step-box input")].map((input) => input.id), lesson.id).toEqual(entry?.stepIds.map((id) => `box-${id}`));
      expect([...host.querySelectorAll("label.criterion-box input")].map((input) => input.id), lesson.id).toEqual(entry?.criterionIds.map((id) => `box-${id}`));
      expect([...host.querySelectorAll("li.step")].map((step) => step.id), lesson.id).toEqual(lessonSteps(lesson).map((step) => step.id));
      expect([...host.querySelectorAll("figure.code-box[id]")].map((file) => file.id), lesson.id).toEqual(lesson.files.map((file) => file.id));
    }
  });

  it("points every File: line at a file figure on the same page", () => {
    let refs = 0;
    for (const lesson of lessons) {
      const host = page(lesson.id);
      for (const link of host.querySelectorAll(".file-ref a")) {
        refs += 1;
        const target = host.querySelector(`figure.code-box[id="${link.getAttribute("href")?.slice(1)}"]`);
        expect(target?.querySelector("figcaption code")?.textContent, lesson.id).toBe(link.textContent);
      }
    }
    expect(refs).toBe(course.expected.files);
  });

  it("keeps every reference file's code as written, and counts its lines", () => {
    for (const lesson of lessons) {
      const host = page(lesson.id);
      for (const file of lesson.files) {
        const figure = host.querySelector(`[id="${file.id}"]`);
        expect(figure?.querySelector("pre code")?.textContent, file.id).toBe(file.code);
        const lines = file.code.replace(/\n$/, "").split("\n").length;
        expect(figure?.querySelector(".line-count")?.textContent, file.id).toBe(lines === 1 ? "1 line" : `${lines} lines`);
      }
    }
  });

  it("has no reference section on a lesson with no files, and no criteria list on one with no criteria", () => {
    for (const id of ["f0", "g0"]) {
      expect(getLesson(id).files).toEqual([]);
      expect(page(id).querySelector("section.reference-files")).toBeNull();
    }
    for (const id of ["setup", "t0"]) {
      expect(page(id).querySelector("ul.criteria")).toBeNull();
      expect(page(id).querySelectorAll("label.step-box")).toHaveLength(lessonSteps(getLesson(id)).length);
    }
  });

  it("keeps the items of m1's fourth step in order, the ones after the check too", () => {
    const children = [...(page("m1").querySelector("li#m1-s4")?.children ?? [])].map((child) => child.className || child.tagName.toLowerCase());
    const check = children.indexOf("check-line");
    expect(check).toBeGreaterThan(0);
    expect(children.slice(check + 1)).toContain("sub-label");
    expect(children.slice(-2)).toEqual(["fix", "box step-box"]);
  });

  it("writes the 4 tables with an empty header cell without an empty th", () => {
    for (const id of ["c10", "c11", "w1", "f4"]) {
      const head = [...page(id).querySelectorAll("table.data-table thead tr > *")];
      expect(head[0]?.tagName, id).toBe("TD");
      expect(head.slice(1).every((cell) => cell.tagName === "TH" && cell.getAttribute("scope") === "col"), id).toBe(true);
    }
    expect(count("th:empty")).toBe(0);
  });

  it("labels every body cell of l1's 5-column table for the stacked view", () => {
    const table = [...page("l1").querySelectorAll("table.data-table")].find((each) => each.querySelectorAll("thead tr > *").length === 5);
    const heads = [...(table?.querySelectorAll("thead th") ?? [])].map((cell) => cell.textContent);
    expect(heads).toHaveLength(5);
    for (const row of table?.querySelectorAll("tbody tr") ?? []) expect([...row.children].map((cell) => cell.getAttribute("data-label"))).toEqual(heads);
  });

  it("shows the capstone's badge and its criteria ids", () => {
    const host = page("capstone");
    expect(host.querySelector(".lesson-badge")?.textContent).toBe("\u2605");
    expect(getLesson("capstone").finderLabel).toBeNull();
    expect(host.querySelector("label.criterion-box input")?.id).toBe("box-capstone-c1");
  });

  it("shows code that holds &lt; as those 4 characters", () => {
    for (const id of ["m3", "b2", "c2", "c7"]) {
      const codes = [...page(id).querySelectorAll("section.reference-files pre code")].map((code) => code.textContent ?? "");
      expect(codes.some((code) => code.includes("&lt;")), id).toBe(true);
    }
  });

  it("writes no style attribute, no style or script element, no inline handler and no outside host but a link", () => {
    expect(count("style, script, iframe, object, embed, img, link, form")).toBe(0);
    const names = new Set([...whole.querySelectorAll("*")].flatMap((each) => each.getAttributeNames()));
    expect([...names].sort()).toEqual([
      "aria-hidden", "aria-label", "aria-labelledby", "aria-live", "class", "data-label", "disabled", "for", "height", "href", "id", "preserveAspectRatio", "rel", "role", "scope", "tabindex", "type", "viewBox", "width",
    ]);
    // Width and height are svg geometry on the weights bars, and nothing else has them.
    expect([...whole.querySelectorAll("[width], [height]")].every((each) => each.tagName.toLowerCase() === "rect")).toBe(true);
    const outside = [...whole.querySelectorAll("[href]")].filter((link) => !/^[#/]/.test(link.getAttribute("href") ?? ""));
    expect(outside.length).toBeGreaterThan(100);
    expect(outside.every((link) => link.tagName === "A" && link.getAttribute("href")?.startsWith("https://"))).toBe(true);
  });

  it("sets raw HTML only inside code boxes: every other element comes from the inline tree", () => {
    const spans = [...whole.querySelectorAll("span[class^='hljs-']")];
    expect(spans.length).toBeGreaterThan(1000);
    expect(spans.every((span) => span.closest("figure.code-box pre code") !== null)).toBe(true);
  });

  it("names every scrolling region and makes it reachable by keyboard", () => {
    const regions = [...whole.querySelectorAll("pre")];
    expect(regions.length).toBe(course.expected.files + kindCount("command") + kindCount("diagram"));
    expect(regions.every((pre) => pre.getAttribute("tabindex") === "0" && pre.getAttribute("role") === "group" && (pre.getAttribute("aria-label") ?? "") !== "")).toBe(true);
  });

  it("steps headings down without a gap: h1, then h2, then h3 for step titles", () => {
    for (const lesson of lessons) {
      const levels = [...page(lesson.id).querySelectorAll("h1, h2, h3, h4, h5, h6")].map((heading) => Number(heading.tagName.slice(1)));
      expect(levels[0], lesson.id).toBe(1);
      expect(levels.every((level, at) => at === 0 || level - (levels[at - 1] as number) <= 1), lesson.id).toBe(true);
      expect(Math.max(...levels), lesson.id).toBe(3);
    }
  });
});

describe("the real pages and stages, rendered", () => {
  it("shows every word, code span and link of the 5 block pages as the content files hold it", () => {
    for (const [id, content] of Object.entries(course.pages)) {
      expect(pageShown(dom(<BlockList blocks={content.blocks} />, index)), id).toEqual(contentShown(content.blocks));
    }
  });

  it("writes the outside links of the 5 block pages with rel noopener noreferrer and no target", () => {
    const files = new Set(Object.values(course.pages).map((content) => content.file));
    const host = dom(<>{Object.values(course.pages).map((content) => <BlockList key={content.file} blocks={content.blocks} />)}</>, index);
    const outside = [...host.querySelectorAll("a[href^='https://']")];
    expect(outside.map((link) => link.getAttribute("href"))).toEqual(outsideLinks((file) => files.has(file)));
    expect(outside.every((link) => link.getAttribute("rel") === "noopener noreferrer" && !link.hasAttribute("target"))).toBe(true);
  });

  it("renders the 5 block pages, each block of each kind", () => {
    for (const [id, content] of Object.entries(course.pages)) {
      const host = dom(<BlockList blocks={content.blocks} />, index);
      expect(host.children.length, id).toBe(content.blocks.length);
      expect(markup(<BlockList blocks={content.blocks} />, index), id).not.toMatch(/\sstyle=|<style|<script/);
    }
  });

  it("gives the exam maps page its 3 anchors, 15 group rows and 78 lesson links", () => {
    const host = dom(<BlockList blocks={course.pages["exam-maps"].blocks} />, index);
    expect([...host.querySelectorAll(".block-heading-anchor")].map((heading) => heading.id)).toEqual(["exam-aws", "exam-ms", "exam-google"]);
    expect(host.querySelectorAll("tr.group > th[scope=colgroup][colspan='3']")).toHaveLength(15);
    const links = [...host.querySelectorAll("td a")];
    expect(links).toHaveLength(78);
    expect(links.every((link) => /^\/lessons\/[a-z0-9]+\/?$/.test(link.getAttribute("href") ?? ""))).toBe(true);
  });

  it("renders the setup page's quote, diagram and note, and the rules as an ordered list of 5", () => {
    const setup = dom(<BlockList blocks={course.pages.setup.blocks} />, index);
    expect(setup.querySelectorAll("blockquote, figure.diagram, div.note")).toHaveLength(3);
    expect(setup.querySelectorAll("h2.block-heading")).toHaveLength(3);
    const laws = dom(<BlockList blocks={course.pages.laws.blocks} />, index);
    expect(laws.querySelectorAll("ol.block-items > li")).toHaveLength(5);
    expect(laws.querySelectorAll("ol.block-items > li > strong")).toHaveLength(5);
  });

  it("renders a card for each of the 9 stages, with its labels and its first lesson", () => {
    const host = dom(
      <>
        {course.stages.map((stage) => (
          <StageCard key={stage.id} stage={stage} />
        ))}
      </>,
      index,
    );
    expect([...host.querySelectorAll("article.stage-card")].map((card) => card.className)).toEqual(course.stages.map((stage) => `stage-card stage-${stage.id}`));
    expect([...host.querySelectorAll(".stage-label")].map((label) => label.textContent)).toEqual(course.stages.map((stage) => stage.label));
    expect([...host.querySelectorAll("a.stage-start")].map((link) => link.textContent)).toEqual(course.stages.map((stage) => stage.startText));
    expect([...host.querySelectorAll(".stage-count")].map((each) => each.textContent)).toEqual(course.stages.map((stage) => `0 of ${stage.lessons.length} done`));
  });
});
