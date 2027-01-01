// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { CourseCount } from "@/components/progress/course-count";
import { WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(cleanup);

describe("CourseCount", () => {
  it('says "N of M lessons done" and draws 1 bar segment per lesson in its stage\'s class', () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <CourseCount />
      </WithProgress>,
    );
    const segments = (): string[] => [...page.querySelectorAll(".course-bar > span")].map((each) => each.className);
    expect(page.querySelector(".course-count")?.textContent).toBe("0 of 3 lessons done");
    expect(segments()).toEqual(["stage-build", "stage-build", "stage-ship"]);
    act(() => store.replace(WITH_UNKNOWN));
    expect(page.querySelector(".course-count")?.textContent).toBe("2 of 3 lessons done");
    expect(segments()).toEqual(["stage-build on", "stage-build", "stage-ship on"]);
  });

  it("hides the bar from screen readers, because the sentence says the same", () => {
    const page = render(
      <WithProgress>
        <CourseCount />
      </WithProgress>,
    );
    expect(page.querySelector(".course-bar")?.getAttribute("aria-hidden")).toBe("true");
    expect(page.querySelector(".course-bar")?.textContent).toBe("");
  });
});
