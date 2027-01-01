// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgressReset } from "@/components/progress/progress-reset";
import type { ProgressStore } from "@/progress/progress-store";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import { MemoryStorage, namedError } from "../../../fixtures/memory-storage";
import { EMPTY, TYPICAL, WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { button, cleanup, click, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const page = (store: ProgressStore = makeStore()) =>
  render(
    <WithProgress store={store}>
      <ProgressReset />
    </WithProgress>,
  );
const holding = (state: typeof TYPICAL, storage = new MemoryStorage()): ProgressStore => {
  const store = makeStore(storage);
  store.replace(state);
  return store;
};
const status = (container: HTMLElement): Element | null => container.querySelector("[role=status]");

describe("ProgressReset", () => {
  it("is off while there is nothing to remove", () => {
    const container = page();
    expect(button(container, "Reset progress")?.disabled).toBe(true);
    expect(status(container)?.textContent).toBe("");
  });

  it("asks first, says what would go, and changes nothing on Cancel", () => {
    const store = holding(TYPICAL);
    const container = page(store);
    click(button(container, "Reset progress"));
    const confirm = container.querySelector(".confirm");
    expect(confirm?.querySelector("h3")?.textContent).toBe("Remove all progress from this browser?");
    expect(confirm?.getAttribute("aria-labelledby")).toBe(confirm?.querySelector("h3")?.id);
    expect(confirm?.textContent).toContain("That is 2 lessons done, 2 steps done and 1 criterion met. Download a progress file first if you want to keep them.");
    expect(document.activeElement).toBe(confirm);

    click(button(container, "Cancel"));
    expect(container.querySelector(".confirm")).toBeNull();
    expect(store.snapshot().state).toEqual(TYPICAL);
    expect(document.activeElement).toBe(button(container, "Reset progress"));
  });

  it("removes progress only after the confirm, and only this site's own key", () => {
    const storage = new MemoryStorage();
    storage.items.set("another-site:progress:v1", "theirs");
    const store = holding(WITH_UNKNOWN, storage);
    const container = page(store);
    click(button(container, "Reset progress"));
    expect(container.querySelector(".confirm")?.textContent).toContain("1 criterion met and 4 items this course no longer has.");
    click(button(container, "Remove my progress"));
    expect(store.snapshot().state).toEqual(EMPTY);
    expect([...storage.items.keys()]).toEqual(["another-site:progress:v1"]);
    expect(status(container)?.textContent).toBe("Progress removed from this browser.");
    expect(document.activeElement).toBe(status(container));
    expect(button(container, "Reset progress")?.disabled).toBe(true);
  });

  it("can remove saved progress that could not be read", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    storage.items.set(PROGRESS_STORAGE_KEY, "{oops");
    const container = page(makeStore(storage));
    expect(button(container, "Reset progress")?.disabled).toBe(false);
    click(button(container, "Reset progress"));
    click(button(container, "Remove my progress"));
    expect(storage.items.has(PROGRESS_STORAGE_KEY)).toBe(false);
    expect(button(container, "Reset progress")?.disabled).toBe(true);
  });

  it("doesn't claim a removal that failed", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    const store = holding(TYPICAL, storage);
    const container = page(store);
    click(button(container, "Reset progress"));
    storage.failWith = namedError("SecurityError");
    click(button(container, "Remove my progress"));
    expect(store.snapshot().state).toEqual(EMPTY);
    expect(status(container)?.textContent).toBe("Progress is cleared for this visit, but the saved copy could not be removed from this browser.");
    expect(status(container)?.className).toBe("notice");
  });

  it("clears its last message when asked again", () => {
    const store = holding(TYPICAL);
    const container = page(store);
    click(button(container, "Reset progress"));
    click(button(container, "Remove my progress"));
    expect(status(container)?.textContent).toBe("Progress removed from this browser.");
    act(() => store.setItem("doneSteps", "m1-s1", true));
    click(button(container, "Reset progress"));
    expect(status(container)?.textContent).toBe("");
    expect(button(container, "Reset progress")?.disabled).toBe(true);
    expect(container.querySelector(".confirm")?.textContent).toContain("That is 0 lessons done, 1 step done and 0 criteria met.");
  });

  it("takes its result line away once progress changes again, so it never stands beside a newer state", () => {
    const store = holding(TYPICAL);
    const container = page(store);
    click(button(container, "Reset progress"));
    click(button(container, "Remove my progress"));
    expect(status(container)?.textContent).toBe("Progress removed from this browser.");
    act(() => store.replace(TYPICAL));
    expect(status(container)?.textContent).toBe("");
    expect(button(container, "Reset progress")?.disabled).toBe(false);
  });

  it("keeps its question open, with the new numbers, when progress changes somewhere else", () => {
    const store = holding(TYPICAL);
    const container = page(store);
    click(button(container, "Reset progress"));
    act(() => store.setItem("doneSteps", "m1-s2", true));
    expect(container.querySelector(".confirm")?.textContent).toContain("That is 2 lessons done, 3 steps done and 1 criterion met.");
  });
});
