// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { LessonDoneBox } from "@/components/progress/lesson-done-box";
import { EMPTY } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, click, render } from "../../../helpers/render";

afterEach(cleanup);

describe("LessonDoneBox", () => {
  it('is labelled "Done" and ticks the lesson', () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <LessonDoneBox lessonId="m1" />
      </WithProgress>,
    );
    expect(page.querySelector("label")?.textContent).toBe("Done");
    expect(page.querySelector("label")?.className).toBe("box lesson-done-box");
    click(page.querySelector("#box-m1"));
    expect(store.snapshot().state).toEqual({ ...EMPTY, completedLessons: ["m1"] });
    click(page.querySelector("#box-m1"));
    expect(store.snapshot().state).toEqual(EMPTY);
  });

  it("isn't ticked by ticking every step and criterion of the lesson: the 3 kinds of box are independent", () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <LessonDoneBox lessonId="m1" />
      </WithProgress>,
    );
    act(() => {
      store.setItem("doneSteps", "m1-s1", true);
      store.setItem("doneSteps", "m1-s2", true);
      store.setItem("metCriteria", "m1-c1", true);
    });
    expect(page.querySelector<HTMLInputElement>("#box-m1")?.checked).toBe(false);
  });
});
