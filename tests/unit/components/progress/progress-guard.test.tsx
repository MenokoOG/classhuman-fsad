// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoxCount } from "@/components/progress/box-count";
import { CourseCount } from "@/components/progress/course-count";
import { CriterionBox } from "@/components/progress/criterion-box";
import { LessonDoneBox } from "@/components/progress/lesson-done-box";
import { ProgressGuard } from "@/components/progress/progress-guard";
import { StageCount } from "@/components/progress/stage-count";
import { StepBox } from "@/components/progress/step-box";
import { brokenStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Broken(): ReactNode {
  throw new RangeError("step m1-s1 was ticked");
}

const quiet = () => vi.spyOn(console, "error").mockImplementation(() => undefined);
const entries = (spy: ReturnType<typeof quiet>): unknown[][] => spy.mock.calls.filter((call) => call[0] === "[fsad]");
const alerts = (page: HTMLElement): (string | null)[] => [...page.querySelectorAll("[role=alert]")].map((each) => each.textContent);

describe("ProgressGuard", () => {
  it("shows its children when nothing fails, and logs nothing", () => {
    const spy = quiet();
    const page = render(
      <ProgressGuard what="This box">
        <p>A box</p>
      </ProgressGuard>,
    );
    expect(page.innerHTML).toBe("<p>A box</p>");
    expect(spy).not.toHaveBeenCalled();
  });

  it("says what stopped in a paragraph of its own, and logs the progress unit with a code", () => {
    const spy = quiet();
    const page = render(
      <>
        <p>The lesson text</p>
        <ProgressGuard what="This box">
          <Broken />
        </ProgressGuard>
      </>,
    );
    expect(page.innerHTML).toBe('<p>The lesson text</p><p role="alert" class="notice">This box stopped working. Reload the page to try again.</p>');
    expect(entries(spy)).toEqual([["[fsad]", { unit: "progress", route: window.location.pathname, code: "RangeError" }]]);
  });

  it("says it in a span where the part sits inside a paragraph", () => {
    quiet();
    const page = render(
      <p>
        <ProgressGuard what="This count" inline>
          <Broken />
        </ProgressGuard>
      </p>,
    );
    expect(page.innerHTML).toBe('<p><span role="alert" class="notice">This count stopped working. Reload the page to try again.</span></p>');
  });

  it("keeps the course text the part carried, above the message", () => {
    quiet();
    const page = render(
      <ProgressGuard what="This box" keep={<p>The criterion</p>}>
        <Broken />
      </ProgressGuard>,
    );
    expect(page.firstElementChild?.outerHTML).toBe("<p>The criterion</p>");
    expect(alerts(page)).toEqual(["This box stopped working. Reload the page to try again."]);
  });

  it("never puts the error's own words on the page or in the log", () => {
    const spy = quiet();
    const page = render(
      <ProgressGuard what="This box">
        <Broken />
      </ProgressGuard>,
    );
    expect(page.textContent).not.toContain("m1-s1");
    expect(JSON.stringify(entries(spy))).not.toContain("m1-s1");
  });
});

describe("a fault in progress code", () => {
  const MESSAGE = "stopped working. Reload the page to try again.";
  const onBrokenProgress = (part: ReactNode): HTMLElement =>
    render(
      <WithProgress store={brokenStore()}>
        <p className="lesson-text">The lesson text</p>
        {part}
      </WithProgress>,
    );

  it.each([
    ["a step box", <StepBox key="a" stepId="m1-s1" />, "This box"],
    ["a lesson's Done box", <LessonDoneBox key="b" lessonId="m1" />, "This box"],
    ["a lesson's box count", <BoxCount key="c" lessonId="m1" />, "The box count"],
    ["the course count", <CourseCount key="d" />, "The lesson count"],
  ])("stays inside %s, and the lesson text stays on the page", (_name, part, what) => {
    const spy = quiet();
    const page = onBrokenProgress(part);
    expect(page.querySelector(".lesson-text")?.textContent).toBe("The lesson text");
    expect(alerts(page)).toEqual([`${what} ${MESSAGE}`]);
    expect(page.querySelector("[role=alert]")?.tagName).toBe("P");
    expect(entries(spy)).toEqual([["[fsad]", { unit: "progress", route: window.location.pathname, code: "RangeError" }]]);
  });

  it("stays inside a stage count, which sits in a paragraph, so the message is a span", () => {
    quiet();
    const page = onBrokenProgress(
      <p className="stage-links">
        <StageCount stageId="build" />
      </p>,
    );
    expect(page.querySelector(".stage-links")?.innerHTML).toBe(`<span role="alert" class="notice">This count ${MESSAGE}</span>`);
    expect(page.querySelector(".lesson-text")).not.toBeNull();
  });

  it("stays inside a criterion box, and the criterion's own words stay readable", () => {
    quiet();
    const page = onBrokenProgress(
      <ul>
        <li>
          <CriterionBox criterionId="m1-c1">
            The suite is <code>green</code>.
          </CriterionBox>
        </li>
      </ul>,
    );
    expect(page.querySelector("li")?.innerHTML).toBe(`<p>The suite is <code>green</code>.</p><p role="alert" class="notice">This box ${MESSAGE}</p>`);
    expect(page.querySelector("input")).toBeNull();
  });

  it("in 1 box leaves the boxes beside it working", () => {
    quiet();
    const page = render(
      <>
        <WithProgress store={brokenStore()}>
          <StepBox stepId="m1-s1" />
        </WithProgress>
        <WithProgress>
          <StepBox stepId="m1-s2" />
        </WithProgress>
      </>,
    );
    expect(alerts(page)).toHaveLength(1);
    expect(page.querySelector("#box-m1-s2")).not.toBeNull();
  });
});
