// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgressBox } from "@/components/progress/progress-box";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import { MemoryStorage } from "../../../fixtures/memory-storage";
import { TYPICAL } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, click, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function seeded(): MemoryStorage {
  const storage = new MemoryStorage();
  storage.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
  return storage;
}

const box = (itemId: string) => (
  <ProgressBox list="doneSteps" itemId={itemId} className="box step-box">
    A label
  </ProgressBox>
);

describe("ProgressBox", () => {
  it("is a checkbox with the id box-<item id> and a visible label, unticked and off in the HTML the build writes", () => {
    const html = renderToStaticMarkup(<WithProgress store={makeStore(seeded())}>{box("m1-s1")}</WithProgress>);
    expect(html).toBe('<label class="box step-box" for="box-m1-s1"><input type="checkbox" id="box-m1-s1" disabled=""/><span>A label</span></label>');
  });

  it("can't be ticked until the page's scripts run it, so no tick is made that nothing would save", () => {
    const store = makeStore(seeded());
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(<WithProgress store={store}>{box("m1-s2")}</WithProgress>);
    document.body.append(host);
    const input = host.querySelector<HTMLInputElement>("#box-m1-s2");
    expect(input?.disabled).toBe(true);
    input?.click();
    expect(input?.checked).toBe(false);

    let root: Root | undefined;
    act(() => {
      root = hydrateRoot(host, <WithProgress store={store}>{box("m1-s2")}</WithProgress>);
    });
    expect(input?.disabled).toBe(false);
    click(input);
    expect(store.snapshot().state.doneSteps).toContain("m1-s2");
    act(() => root?.unmount());
    host.remove();
  });

  it("is on at once when the browser itself draws it, as after a move between pages", () => {
    const page = render(<WithProgress store={makeStore()}>{box("m1-s1")}</WithProgress>);
    expect(page.querySelector<HTMLInputElement>("#box-m1-s1")?.disabled).toBe(false);
  });

  it("shows a saved tick once the browser has read storage", () => {
    const page = render(<WithProgress store={makeStore(seeded())}>{box("m1-s1")}</WithProgress>);
    expect(page.querySelector<HTMLInputElement>("#box-m1-s1")?.checked).toBe(true);
  });

  it("ticks and unticks through the store, and each change is saved at once", () => {
    const storage = new MemoryStorage();
    const store = makeStore(storage);
    const page = render(<WithProgress store={store}>{box("m1-s2")}</WithProgress>);
    const input = page.querySelector<HTMLInputElement>("#box-m1-s2");
    expect(input?.checked).toBe(false);

    click(input);
    expect(input?.checked).toBe(true);
    expect(store.snapshot().state.doneSteps).toEqual(["m1-s2"]);
    expect(JSON.parse(storage.items.get(PROGRESS_STORAGE_KEY) ?? "").doneSteps).toEqual(["m1-s2"]);

    click(input);
    expect(input?.checked).toBe(false);
    expect(store.snapshot().state.doneSteps).toEqual([]);
  });

  it("follows a change made somewhere else", () => {
    const store = makeStore();
    const page = render(<WithProgress store={store}>{box("m1-s1")}</WithProgress>);
    act(() => store.setItem("doneSteps", "m1-s1", true));
    expect(page.querySelector<HTMLInputElement>("#box-m1-s1")?.checked).toBe(true);
  });

  it("is ticked by a click on its label", () => {
    const store = makeStore();
    const page = render(<WithProgress store={store}>{box("m1-s1")}</WithProgress>);
    click(page.querySelector("label span"));
    expect(store.snapshot().state.doneSteps).toEqual(["m1-s1"]);
  });

  it("says so when a tick can't be kept, logs a code without the id, and stays unticked", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const store = makeStore();
    const page = render(<WithProgress store={store}>{box("Not A Slug")}</WithProgress>);
    expect(page.querySelector("[role=alert]")).toBeNull();
    click(page.querySelector("input"));
    expect(page.querySelector("[role=alert]")?.textContent).toBe("This box could not be saved, so it is not ticked.");
    expect(page.querySelector<HTMLInputElement>("input")?.checked).toBe(false);
    expect(store.snapshot().state.doneSteps).toEqual([]);
    expect(spy.mock.calls).toEqual([["[fsad]", { unit: "progress", route: window.location.pathname, code: "TICK_RangeError" }]]);
  });
});
