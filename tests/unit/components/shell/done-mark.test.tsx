// @vitest-environment jsdom
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DoneMark } from "@/components/shell/done-mark";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import { MemoryStorage } from "../../../fixtures/memory-storage";
import { TYPICAL } from "../../../fixtures/progress-samples";
import { brokenStore, makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";
import { staticDom } from "./support/static-dom";

afterEach(cleanup);

/** Storage that already holds the sample progress: lessons m1 and cap are done, m2 isn't. */
function savedStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  storage.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
  return storage;
}

describe("DoneMark", () => {
  it("says only the name, and draws nothing, for a lesson that isn't done", () => {
    const page = render(
      <WithProgress store={makeStore(savedStorage())}>
        <DoneMark lessonId="m2" name="2 Loop" />
      </WithProgress>,
    );
    expect(page.textContent).toBe("2 Loop");
    expect(page.querySelector("svg")).toBeNull();
  });

  it("adds \", done\" to the name and draws a check mark for a lesson that is done", () => {
    const page = render(
      <WithProgress store={makeStore(savedStorage())}>
        <DoneMark lessonId="m1" name="Lesson 1, Model" />
      </WithProgress>,
    );
    const name = page.querySelector(".visually-hidden");
    expect(name?.textContent).toBe("Lesson 1, Model, done");
    // One text node, so the name is read as written, with no stray space before the comma.
    expect(name?.childNodes).toHaveLength(1);
    const mark = page.querySelector("svg.done-mark");
    expect(mark?.getAttribute("aria-hidden")).toBe("true");
    expect(mark?.getAttribute("focusable")).toBe("false");
    expect(page.querySelectorAll("svg")).toHaveLength(1);
  });

  it("follows the store when a lesson is ticked and unticked", () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <DoneMark lessonId="m2" name="2 Loop" />
      </WithProgress>,
    );
    expect(page.textContent).toBe("2 Loop");
    act(() => store.setItem("completedLessons", "m2", true));
    expect(page.textContent).toBe("2 Loop, done");
    expect(page.querySelector("svg.done-mark")).not.toBeNull();
    act(() => store.setItem("completedLessons", "m2", false));
    expect(page.textContent).toBe("2 Loop");
    expect(page.querySelector("svg")).toBeNull();
  });

  it("is not done on the server, whatever the browser saved", () => {
    const page = staticDom(
      <WithProgress store={makeStore(savedStorage())}>
        <DoneMark lessonId="m1" name="1 Model" />
      </WithProgress>,
    );
    expect(page.innerHTML).toBe('<span class="visually-hidden">1 Model</span>');
  });

  it("doesn't count a step or a criterion with the same id as a done lesson", () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <DoneMark lessonId="m1" name="1 Model" />
      </WithProgress>,
    );
    act(() => store.setItem("doneSteps", "m1-s1", true));
    act(() => store.setItem("metCriteria", "m1-c1", true));
    expect(page.textContent).toBe("1 Model");
  });

  it("refuses to render outside a progress provider", () => {
    expect(() => renderToStaticMarkup(<DoneMark lessonId="m1" name="1 Model" />)).toThrow(/ProgressProvider/);
  });

  it("keeps the link's name, and logs a code, when progress code fails inside it", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <WithProgress store={brokenStore()}>
        <a href="#m1">
          <DoneMark lessonId="m1" name="Lesson 1, Model" />
          <span aria-hidden="true">Model</span>
        </a>
      </WithProgress>,
    );
    expect(page.querySelector("a")?.innerHTML).toBe('<span class="visually-hidden">Lesson 1, Model</span><span aria-hidden="true">Model</span>');
    expect(spy.mock.calls.filter((call) => call[0] === "[fsad]")).toEqual([["[fsad]", { unit: "progress", route: window.location.pathname, code: "RangeError" }]]);
    vi.restoreAllMocks();
  });
});
