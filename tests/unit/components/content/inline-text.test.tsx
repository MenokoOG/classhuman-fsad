// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { CourseLink } from "@/components/content/course-link";
import { InlineText } from "@/components/content/inline-text";
import { parseInline } from "@/content/parse-inline";
import type { LinkTarget } from "@/content/types";
import { dom, markup } from "./support/render-content";

const inline = (text: string) => parseInline("content/test.md", 1, "paragraph", text);
const html = (text: string, lessonId?: string): string => markup(<InlineText text={inline(text)} lessonId={lessonId} />);

describe("InlineText", () => {
  it("renders text, code, strong and emphasis as elements", () => {
    expect(html("Plain, `code`, **bold** and *em*.")).toBe("Plain, <code>code</code>, <strong>bold</strong> and <em>em</em>.");
  });

  it("keeps code inside strong, emphasis and a link", () => {
    expect(html("**Run `pytest`** then *read `it`*.")).toBe("<strong>Run <code>pytest</code></strong> then <em>read <code>it</code></em>.");
    expect(html("[the `uv` docs](https://docs.astral.sh/uv/)")).toBe('<a href="https://docs.astral.sh/uv/" rel="noopener noreferrer">the <code>uv</code> docs</a>');
  });

  it("writes markup in the text as text, never as elements", () => {
    const host = dom(<InlineText text={inline("A <b>tag</b> & an `<img src=x onerror=alert(1)>` and \\*stars\\*.")} />);
    expect(host.querySelectorAll("b, img")).toHaveLength(0);
    expect(host.textContent).toBe("A <b>tag</b> & an <img src=x onerror=alert(1)> and *stars*.");
  });

  it("renders an empty run as nothing", () => {
    expect(markup(<InlineText text={[]} />)).toBe("");
  });

  it("hands a link its target and the lesson it sits in", () => {
    expect(html("[a file](file:f-m1-2)", "m1")).toBe('<a href="#f-m1-2">a file</a>');
    expect(html("[a file](file:f-m1-2)", "m2")).toMatch(/^<a href="\/lessons\/m1\/?#f-m1-2">a file<\/a>$/);
  });
});

describe("CourseLink", () => {
  const href = (target: LinkTarget, lessonId?: string): string | null | undefined =>
    dom(
      <CourseLink target={target} lessonId={lessonId}>
        text
      </CourseLink>,
    )
      .querySelector("a")
      ?.getAttribute("href");

  it("writes an outside link as a plain anchor to the same URL, which hands the other site no opener and no referrer", () => {
    expect(markup(<CourseLink target={{ kind: "https", url: "https://example.com/a?b=1&c=2" }}>out</CourseLink>)).toBe(
      '<a href="https://example.com/a?b=1&amp;c=2" rel="noopener noreferrer">out</a>',
    );
  });

  it("gives a link inside the site no rel and no target", () => {
    const inside = dom(
      <>
        <CourseLink target={{ kind: "lesson", lessonId: "m1" }}>a lesson</CourseLink>
        <CourseLink target={{ kind: "file", fileId: "f-m1-1" }} lessonId="m1">
          a file
        </CourseLink>
      </>,
    );
    expect([...inside.querySelectorAll("a")].map((link) => [link.hasAttribute("rel"), link.hasAttribute("target")])).toEqual([
      [false, false],
      [false, false],
    ]);
  });

  it("links a lesson, a page and a page anchor inside the site", () => {
    expect(href({ kind: "lesson", lessonId: "m1" })).toMatch(/^\/lessons\/m1\/?$/);
    expect(href({ kind: "page", pageId: "tested", anchor: null })).toMatch(/^\/tested\/?$/);
    expect(href({ kind: "page", pageId: "exam-maps", anchor: "exam-aws" })).toMatch(/^\/exam-maps\/?#exam-aws$/);
    expect(href({ kind: "page", pageId: "laws", anchor: null })).toBe("/#rules");
  });

  it("links a file on the same lesson page by its anchor alone, and one on another page by its path", () => {
    expect(href({ kind: "file", fileId: "f-m1-1" }, "m1")).toBe("#f-m1-1");
    expect(href({ kind: "file", fileId: "f-setup-1" }, "m1")).toMatch(/^\/lessons\/setup\/?#f-setup-1$/);
    expect(href({ kind: "file", fileId: "f-setup-1" })).toMatch(/^\/lessons\/setup\/?#f-setup-1$/);
  });
});
