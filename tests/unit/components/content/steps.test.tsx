// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { CriteriaList } from "@/components/content/criteria-list";
import { StepItem } from "@/components/content/step-item";
import { StepList } from "@/components/content/step-list";
import type { Step } from "@/content/types";
import { blockOf, dom, everyBlockLesson, markup, texts } from "./support/render-content";

const lesson = everyBlockLesson();
const block = blockOf(lesson.steps, "steps");
const list = (): HTMLElement => dom(<StepList block={block} lessonId={lesson.id} files={lesson.files} />);
const first = (): Element => list().querySelector("li#z9-s1") as Element;

describe("StepList", () => {
  it("is an ordered list with 1 item per step, each under its step id", () => {
    const host = list();
    expect(host.firstElementChild?.tagName).toBe("OL");
    expect(host.firstElementChild?.className).toBe("step-list");
    expect([...host.querySelectorAll("ol > li")].map((step) => step.id)).toEqual(["z9-s1", "z9-s2"]);
  });
});

describe("StepItem", () => {
  it("shows the title as an h3", () => {
    expect(texts(list(), "li > h3")).toEqual(["Make the file", "Break it on purpose"]);
  });

  it("keeps the step's items in the order they were written, the ones after the check too", () => {
    const kinds = [...first().children].map((child) => (child.tagName === "P" ? `p.${child.className}` : `${child.tagName.toLowerCase()}.${child.className}`));
    expect(kinds).toEqual([
      "h3.step-title",
      "p.sub-label",
      "p.",
      "p.file-ref",
      "figure.code-box command",
      "div.check-line",
      "p.",
      "div.note",
      "details.reveal",
      "details.fix",
      "label.box step-box",
    ]);
  });

  it('leads the check with "Check." in a box of its own', () => {
    const check = first().querySelector(".check-line");
    expect(check?.textContent).toBe("Check. It prints ok.");
    expect(check?.querySelector("strong")?.textContent).toBe("Check.");
    expect(check?.querySelector("code")?.textContent).toBe("ok");
  });

  it("shows a File: line as a link to the file on the same page, by the file's path", () => {
    const ref = first().querySelector(".file-ref");
    expect(ref?.textContent).toBe("Reference file: server/app.py");
    expect(ref?.querySelector("a")?.getAttribute("href")).toBe("#f-z9-1");
    expect(ref?.querySelector("a code")?.textContent).toBe("server/app.py");
  });

  it("shows the file's label where it has one", () => {
    const step: Step = { id: "z9-s9", title: "Add to the README", breakIt: false, line: 1, fix: [{ kind: "text", text: "Fix it." }], items: [{ kind: "file-ref", fileId: "f-z9-2", line: 2 }, { kind: "check", line: 3, text: [{ kind: "text", text: "Saved." }] }] };
    const host = dom(<StepItem step={step} lessonId="z9" files={lesson.files} />);
    expect(host.querySelector(".file-ref")?.textContent).toBe("Reference file: README.md (add at the end)");
    expect(host.querySelector(".file-ref a")?.getAttribute("href")).toBe("#f-z9-2");
  });

  it("stops the build on a File: line that names no file of the lesson", () => {
    const step: Step = { id: "z9-s9", title: "Lost", breakIt: false, line: 1, fix: [{ kind: "text", text: "Fix it." }], items: [{ kind: "file-ref", fileId: "f-z9-9", line: 2 }] };
    expect(() => markup(<StepItem step={step} lessonId="z9" files={lesson.files} />)).toThrow("Step z9-s9 names the file f-z9-9, and its lesson has no such file.");
  });

  it("shows a sub-label in bold, a quoted install line as a command, a note and a reveal", () => {
    const step = first();
    expect(step.querySelector(".sub-label strong")?.textContent).toBe("On Linux");
    expect(step.querySelector("figure.command pre")?.textContent).toBe('uv add "anthropic>=2.19,<3"');
    expect(step.querySelector(".note .note-title")?.textContent).toBe("Inside a step");
    expect(step.querySelector("details.reveal summary")?.textContent).toBe("Self-check: Still fine?");
  });

  it('folds the fix under "If it fails", closed', () => {
    const fix = first().querySelector("details.fix");
    expect(fix?.hasAttribute("open")).toBe(false);
    expect(fix?.querySelector("summary")?.textContent).toBe("If it fails");
    expect(fix?.querySelector("p")?.textContent).toBe("Read the error.");
  });

  it('ends with the box "Done, and the check matched", under the id box-<step id>', () => {
    const host = list();
    expect([...host.querySelectorAll("li > label.step-box input")].map((input) => input.id)).toEqual(["box-z9-s1", "box-z9-s2"]);
    expect(host.querySelector("li > label.step-box")?.textContent).toBe("Done, and the check matched");
    expect(host.querySelector("li#z9-s2")?.lastElementChild?.className).toBe("box step-box");
  });
});

describe("CriteriaList", () => {
  it("is a list of boxes, each labelled by its criterion's text", () => {
    const host = dom(<CriteriaList block={blockOf(lesson.steps, "criteria")} />);
    expect(host.firstElementChild?.tagName).toBe("UL");
    expect(host.firstElementChild?.className).toBe("criteria");
    expect(texts(host, "li > label.criterion-box")).toEqual(["I can swap models by changing configuration only.", "The adapter tests run with no network."]);
    expect([...host.querySelectorAll("input[type=checkbox]")].map((input) => input.id)).toEqual(["box-z9-c1", "box-z9-c2"]);
  });

  it("renders inline text in a label", () => {
    const host = dom(<CriteriaList block={{ kind: "criteria", line: 1, items: [{ id: "z9-c1", text: [{ kind: "text", text: "Run " }, { kind: "code", text: "pytest" }] }] }} />);
    expect(host.querySelector("label code")?.textContent).toBe("pytest");
  });
});
