// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { BlockList } from "@/components/content/block-list";
import type { Block, Course } from "@/content/types";
import { smallCourse } from "../../../fixtures/course/small-course";
import { dom, everyBlockLesson, markup, texts } from "./support/render-content";

const lesson = everyBlockLesson();
const teach = (): HTMLElement => dom(<BlockList blocks={lesson.teach} lesson={lesson} />);
const steps = (): HTMLElement => dom(<BlockList blocks={lesson.steps} lesson={lesson} />);

/** What each of the 15 block kinds looks like on the page: a selector that finds it. */
const MARKS: Readonly<Record<Block["kind"], string>> = {
  paragraph: "p:not([class])",
  small: "p.small",
  heading: "h2.block-heading",
  list: ".block-items",
  docs: "ul.docs",
  table: "table.data-table",
  note: "div.note",
  facts: "dl.facts",
  reveal: "details.reveal",
  command: "figure.code-box.command",
  diagram: "figure.diagram",
  criteria: "ul.criteria",
  weights: "ul.weights",
  quote: "blockquote",
  steps: "ol.step-list",
};

describe("BlockList", () => {
  it("renders every block kind the fixture holds, and the fixture holds all 15", () => {
    const blocks = [...lesson.teach, ...lesson.steps];
    expect(new Set(blocks.map((block) => block.kind))).toEqual(new Set(Object.keys(MARKS)));
    const host = dom(<BlockList blocks={blocks} lesson={lesson} />);
    for (const [kind, selector] of Object.entries(MARKS)) expect(host.querySelector(selector), kind).not.toBeNull();
  });

  it("renders the top-level blocks in the order they were written", () => {
    const tags = [...teach().children].map((child) => `${child.tagName.toLowerCase()}${child.className ? `.${child.className.split(" ")[0]}` : ""}`);
    expect(tags).toEqual([
      "p", "p.small", "h2.block-heading", "ul.block-items", "ol.block-items", "dl.facts", "ul.docs", "table.data-table", "div.note", "div.note", "ul.weights", "blockquote",
      "figure.code-box", "figure.diagram", "figure.diagram", "figure.diagram", "details.reveal", "p", "p",
    ]);
  });

  it("renders a paragraph, a small paragraph and a quote with their inline text", () => {
    const host = teach();
    expect(host.querySelector("p")?.textContent).toBe("A paragraph with a file link and a page link.");
    expect(host.querySelector("p.small")?.textContent).toBe("Versions checked by hand.");
    expect(host.querySelector("blockquote p")?.textContent).toBe("One quoted line.");
  });

  it("renders a paragraph that starts like an opener as a paragraph", () => {
    expect(texts(teach(), "p:not([class])").slice(-2)).toEqual(["Check: this is a paragraph, and so is the next one.", "- not a list"]);
  });

  it("renders a flat list of either kind", () => {
    const host = teach();
    expect(texts(host, "ul.block-items > li")).toEqual(["First item", "Second item with code"]);
    expect(texts(host, "ol.block-items > li")).toEqual(["One", "Two", "Three"]);
  });

  it("renders a heading as an h2 by default, and as an h3 when asked", () => {
    expect(texts(teach(), "h2")).toEqual(["A heading"]);
    const host = dom(<BlockList blocks={lesson.teach} lesson={lesson} headingLevel={3} />);
    expect(host.querySelectorAll("h2")).toHaveLength(0);
    expect(host.querySelector("h3.block-heading")?.textContent).toBe("A heading");
  });

  it("gives an anchored heading its id, and marks it", () => {
    const pages = (smallCourse() as Course).pages;
    const host = dom(<BlockList blocks={pages["exam-maps"].blocks} />);
    expect(host.querySelector("h2")?.id).toBe("exam-aws");
    expect(host.querySelector("h2")?.className).toBe("block-heading block-heading-anchor");
    expect(teach().querySelector("h2")?.hasAttribute("id")).toBe(false);
  });

  it("renders a command as a code box captioned with its language", () => {
    const host = teach();
    expect(host.querySelector("figure.command figcaption code")?.textContent).toBe("python");
    expect(host.querySelector("figure.command pre")?.textContent).toBe('print("hi")');
  });

  it("links a file of the lesson by its anchor alone, and resolves a page link without a lesson", () => {
    expect([...teach().querySelectorAll("p:first-child a")].map((link) => link.getAttribute("href") ?? "")).toEqual([
      "#f-z9-1",
      expect.stringMatching(/^\/exam-maps\/?#exam-aws$/),
    ]);
    const pages = (smallCourse() as Course).pages;
    expect(dom(<BlockList blocks={pages.setup.blocks} />).querySelector("a")?.getAttribute("href")).toBe("/#rules");
  });

  it("hands the steps block the lesson's files", () => {
    expect(steps().querySelector("li#z9-s1 .file-ref a")?.getAttribute("href")).toBe("#f-z9-1");
  });

  it("renders the steps column: heading, small text, list, note, reveal, command, steps and criteria", () => {
    const tags = [...steps().children].map((child) => `${child.tagName.toLowerCase()}.${child.className.split(" ")[0]}`);
    expect(tags).toEqual(["h2.block-heading", "p.small", "ul.block-items", "div.note", "details.reveal", "figure.code-box", "ol.step-list", "ul.criteria"]);
  });

  it("stops the build on steps that name a file when it was given no lesson to find the file in", () => {
    const stepsOnly = lesson.steps.filter((block) => block.kind === "steps");
    expect(() => markup(<BlockList blocks={stepsOnly} />)).toThrow("Step z9-s1 names the file f-z9-1, and its lesson has no such file.");
  });

  it("renders nothing for no blocks", () => {
    expect(markup(<BlockList blocks={[]} />)).toBe("");
  });

  it("stops the build on a block kind it doesn't know", () => {
    const odd = { kind: "video", line: 7 } as unknown as Block;
    expect(() => markup(<BlockList blocks={[odd]} />)).toThrow('No component renders a "video" block (line 7).');
  });

  it("writes no style attribute, no style element and no inline event handler", () => {
    const html = markup(<BlockList blocks={[...lesson.teach, ...lesson.steps]} lesson={lesson} />);
    expect(html).not.toMatch(/\sstyle=|<style|\son[a-z]+=/);
  });
});
