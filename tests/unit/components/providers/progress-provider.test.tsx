// @vitest-environment jsdom
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgressProvider, useCourseIndex, useProgress, useProgressReady, useProgressStore } from "@/components/providers/progress-provider";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import { MemoryStorage, namedError } from "../../../fixtures/memory-storage";
import { COURSE, TYPICAL } from "../../../fixtures/progress-samples";
import { APP_VERSION, makeStore, WithProgress } from "../../../helpers/progress";
import { button, cleanup, click, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
});

/** The 3 list sizes, and whether the read failed. */
function Count() {
  const { state, unreadable } = useProgress();
  return <p>{`${state.completedLessons.length}/${state.doneSteps.length}/${state.metCriteria.length}${unreadable ? " unreadable" : ""}`}</p>;
}

function TickStep() {
  const store = useProgressStore();
  return (
    <button type="button" onClick={() => store.setItem("doneSteps", "m1-s2", true)}>
      Tick
    </button>
  );
}

function Facts() {
  const { course, appVersion } = useCourseIndex();
  return <p>{`${course.id} ${course.version} ${course.lessons.length} ${appVersion}`}</p>;
}

const storageEvent = (key: string | null): void => act(() => void window.dispatchEvent(new StorageEvent("storage", { key })));
const codes = (spy: { mock: { calls: unknown[][] } }): string[] => spy.mock.calls.map((call) => (call[1] as { code: string }).code);

function seeded(): MemoryStorage {
  const storage = new MemoryStorage();
  storage.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
  return storage;
}

function Ready() {
  return <p>{useProgressReady() ? "ready" : "not yet"}</p>;
}

describe("useProgressReady", () => {
  it("is false in the HTML the build writes, and true once the browser runs the page", () => {
    expect(renderToStaticMarkup(<Ready />)).toBe("<p>not yet</p>");
    expect(render(<Ready />).textContent).toBe("ready");
  });
});

describe("ProgressProvider", () => {
  it("renders no progress on the server, then reads storage in the browser", () => {
    const onServer = renderToStaticMarkup(
      <WithProgress store={makeStore(seeded())}>
        <Count />
      </WithProgress>,
    );
    expect(onServer).toBe("<p>0/0/0</p>");
    const page = render(
      <WithProgress store={makeStore(seeded())}>
        <Count />
      </WithProgress>,
    );
    expect(page.textContent).toBe("2/2/1");
  });

  it("doesn't read storage until it has mounted", () => {
    const store = makeStore(seeded());
    const load = vi.spyOn(store, "load");
    renderToStaticMarkup(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    expect(load).not.toHaveBeenCalled();
    render(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("makes its own store over this browser's storage, under the course it was given", () => {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
    const page = render(
      <ProgressProvider course={COURSE} appVersion={APP_VERSION}>
        <Count />
        <TickStep />
      </ProgressProvider>,
    );
    expect(page.querySelector("p")?.textContent).toBe("2/2/1");
    click(button(page, "Tick"));
    expect(page.querySelector("p")?.textContent).toBe("2/3/1");
    expect(JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "")).toEqual({ ...TYPICAL, doneSteps: ["m1-s1", "m1-s2", "m2-s1"] });
  });

  it("follows another tab's write to its own key and a cleared storage, and ignores every other key", () => {
    const storage = new MemoryStorage();
    const store = makeStore(storage);
    const page = render(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    expect(page.textContent).toBe("0/0/0");

    storage.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
    storageEvent("some-other-key");
    storageEvent("classhuman-fsad-progress-v1");
    storageEvent("classhuman-fsad:trainer-notes:v1");
    expect(page.textContent).toBe("0/0/0");
    storageEvent(PROGRESS_STORAGE_KEY);
    expect(page.textContent).toBe("2/2/1");

    storage.items.delete(PROGRESS_STORAGE_KEY);
    storageEvent(null);
    expect(page.textContent).toBe("0/0/0");
  });

  it("stops following other tabs once it's gone", () => {
    const store = makeStore(seeded());
    render(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    const load = vi.spyOn(store, "load");
    cleanup();
    window.dispatchEvent(new StorageEvent("storage", { key: PROGRESS_STORAGE_KEY }));
    expect(load).not.toHaveBeenCalled();
  });

  it("re-renders a reader when a box is ticked through the store", () => {
    const page = render(
      <WithProgress>
        <Count />
        <TickStep />
      </WithProgress>,
    );
    click(button(page, "Tick"));
    expect(page.querySelector("p")?.textContent).toBe("0/1/0");
  });

  it("hands down the course index and the app version", () => {
    const page = render(
      <WithProgress>
        <Facts />
      </WithProgress>,
    );
    expect(page.textContent).toBe("test-course 1.0.0 3 0.1.0");
  });

  it("refuses a hook used outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderToStaticMarkup(<Count />)).toThrow(/ProgressProvider/);
    expect(() => renderToStaticMarkup(<TickStep />)).toThrow(/ProgressProvider/);
    expect(() => renderToStaticMarkup(<Facts />)).toThrow(/ProgressProvider/);
  });
});

describe("ProgressProvider's storage log", () => {
  it("logs unreadable saved data once, by a code and without the data", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    storage.items.set(PROGRESS_STORAGE_KEY, '{"secret":"hunter2"}');
    const page = render(
      <WithProgress store={makeStore(storage)}>
        <Count />
      </WithProgress>,
    );
    expect(page.textContent).toBe("0/0/0 unreadable");
    storageEvent(PROGRESS_STORAGE_KEY);
    expect(spy.mock.calls).toEqual([["[fsad]", { unit: "progress", route: window.location.pathname, code: "READ_INVALID" }]]);
    expect(JSON.stringify(spy.mock.calls)).not.toContain("hunter2");
  });

  it.each([
    ["QuotaExceededError", "SAVE_QUOTA"],
    ["SecurityError", "SAVE_DISABLED"],
    ["SomethingElse", "SAVE_UNKNOWN"],
  ])("logs a failed save (%s) once while it lasts, without the ids", (name, code) => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    const store = makeStore(storage);
    render(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    expect(spy).not.toHaveBeenCalled();
    storage.failWrites = namedError(name);
    act(() => store.setItem("completedLessons", "m1", true));
    act(() => store.setItem("completedLessons", "m2", true));
    expect(codes(spy)).toEqual([code]);
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/m1|m2/);
  });

  it("logs a problem again when it comes back after a save that worked", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    const store = makeStore(storage);
    render(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    const full = namedError("QuotaExceededError");
    storage.failWrites = full;
    act(() => store.setItem("doneSteps", "m1-s1", true));
    storage.failWrites = null;
    act(() => store.setItem("doneSteps", "m1-s2", true));
    storage.failWrites = full;
    act(() => store.setItem("doneSteps", "m2-s1", true));
    expect(codes(spy)).toEqual(["SAVE_QUOTA", "SAVE_QUOTA"]);
  });

  it("logs storage that is turned off as soon as it's read", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <WithProgress store={makeStore(null)}>
        <Count />
      </WithProgress>,
    );
    expect(codes(spy)).toEqual(["SAVE_DISABLED"]);
  });

  it("stops logging once it's gone", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    const store = makeStore(storage);
    render(
      <WithProgress store={store}>
        <Count />
      </WithProgress>,
    );
    cleanup();
    storage.failWrites = namedError("QuotaExceededError");
    store.setItem("doneSteps", "m1-s1", true);
    expect(spy).not.toHaveBeenCalled();
  });
});
