// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DiagramBox } from "@/components/content/diagram-box";
import { DocsList } from "@/components/content/docs-list";
import { FactsList } from "@/components/content/facts-list";
import { NoteBox } from "@/components/content/note-box";
import { Weights } from "@/components/content/weights";
import { blockOf, dom, everyBlockLesson, markup, texts } from "./support/render-content";

const lesson = everyBlockLesson();

describe("NoteBox", () => {
  it("shows the title and the paragraph, in the class of its variant", () => {
    const plain = dom(<NoteBox block={blockOf(lesson.teach, "note", 0)} />).firstElementChild;
    expect(plain?.className).toBe("note");
    expect(plain?.getAttribute("role")).toBe("note");
    expect(plain?.querySelector(".note-title")?.textContent).toBe("Pro tip");
    expect(texts(plain as Element, "p")).toEqual(["One paragraph of inline text."]);
    expect(dom(<NoteBox block={blockOf(lesson.teach, "note", 1)} />).firstElementChild?.className).toBe("note note-warn");
    expect(dom(<NoteBox block={blockOf(lesson.steps, "note")} />).firstElementChild?.className).toBe("note note-pause");
  });

  it("shows its command, when it has one, in a code box", () => {
    const note = dom(<NoteBox block={blockOf(lesson.steps, "note")} />);
    expect(note.querySelector(".note-title")?.textContent).toBe("Good place to stop");
    expect(note.querySelector("figure.code-box.command pre")?.textContent).toBe("git status");
    expect(dom(<NoteBox block={blockOf(lesson.teach, "note")} />).querySelector("figure")).toBeNull();
  });
});

describe("FactsList", () => {
  const facts = (): HTMLElement => dom(<FactsList block={blockOf(lesson.teach, "facts")} />);

  it("is a description list with 1 term and 1 description per row", () => {
    const host = facts();
    expect(host.firstElementChild?.tagName).toBe("DL");
    expect(texts(host, "dt")).toEqual(["Build", "Test", "Not tested", "Cost"]);
    expect(texts(host, "dd")).toEqual(["One adapter behind your own types.", "The adapter tests run offline.", "A live model call.", "Nothing."]);
    expect([...host.querySelectorAll("dl > div")].every((row) => row.children.length === 2)).toBe(true);
  });

  it("marks the Build, Test and Not tested rows, and leaves any other row plain", () => {
    expect([...facts().querySelectorAll("dl > div")].map((row) => row.className)).toEqual(["fact fact-build", "fact fact-test", "fact fact-not-tested", "fact"]);
  });
});

describe("DocsList", () => {
  it("lists each link, with the plain text after it", () => {
    const host = dom(<DocsList block={blockOf(lesson.teach, "docs")} />);
    expect(host.firstElementChild?.tagName).toBe("UL");
    expect(texts(host, "li")).toEqual(["node:sqlite", "A course (course)"]);
    expect([...host.querySelectorAll("a")].map((link) => link.getAttribute("href"))).toEqual(["https://nodejs.org/api/sqlite.html", "https://example.com/course?id=1&x=2"]);
  });
});

describe("Weights", () => {
  it("shows each label and value as text, beside a bar drawn as svg geometry", () => {
    const host = dom(<Weights block={blockOf(lesson.teach, "weights")} />);
    expect(texts(host, ".weight-label")).toEqual(["1. Plan and manage an Azure AI solution", "3. Computer vision"]);
    expect(texts(host, ".weight-value")).toEqual(["25 to 30%", "10 to 15%"]);
    expect([...host.querySelectorAll("svg.bar rect")].map((bar) => bar.getAttribute("width"))).toEqual(["85", "42"]);
    expect([...host.querySelectorAll("svg")].every((bar) => bar.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(markup(<Weights block={blockOf(lesson.teach, "weights")} />)).not.toContain("style=");
  });
});

describe("DiagramBox", () => {
  it("shows a titled diagram as a figure with a caption and the text kept as written", () => {
    const host = dom(<DiagramBox block={blockOf(lesson.teach, "diagram", 0)} />);
    expect(host.querySelector("figure")?.className).toBe("diagram");
    expect(host.querySelector("figcaption")?.textContent).toBe("Files in this lesson");
    expect(host.querySelector("pre code")?.textContent).toBe("server/model/claude.py  factory.py");
    expect(host.querySelector("pre code")?.children).toHaveLength(0);
  });

  it("shows no caption for a diagram with no title", () => {
    const host = dom(<DiagramBox block={blockOf(lesson.teach, "diagram", 1)} />);
    expect(host.querySelector("figcaption")).toBeNull();
    expect(host.querySelector("pre")?.textContent).toBe("ask -> plan -> act");
  });

  it("lets a keyboard scroll it, under a name", () => {
    const names = [0, 1, 2].map((nth) => dom(<DiagramBox block={blockOf(lesson.teach, "diagram", nth)} />).querySelector("pre"));
    expect(names.map((pre) => pre?.getAttribute("tabindex"))).toEqual(["0", "0", "0"]);
    expect(names.map((pre) => pre?.getAttribute("role"))).toEqual(["group", "group", "group"]);
    expect(names.map((pre) => pre?.getAttribute("aria-label"))).toEqual(["Files in this lesson", "Flow diagram", "Arrows"]);
  });

  it("names an untitled layout too", () => {
    const host = dom(<DiagramBox block={{ kind: "diagram", variant: "layout", title: null, code: "a/", line: 1 }} />);
    expect(host.querySelector("pre")?.getAttribute("aria-label")).toBe("File layout");
  });
});
