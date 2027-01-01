// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StorageBanner } from "@/components/progress/storage-banner";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import { MemoryStorage, namedError } from "../../../fixtures/memory-storage";
import { TYPICAL, WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const banner = (storage: MemoryStorage | null) => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const store = makeStore(storage);
  const page = render(
    <WithProgress store={store}>
      <StorageBanner />
    </WithProgress>,
  );
  return { store, status: page.querySelector("[role=status]") };
};

describe("StorageBanner", () => {
  it("is an empty live region while everything is saved", () => {
    const { status, store } = banner(new MemoryStorage());
    act(() => store.setItem("completedLessons", "m1", true));
    expect(status?.className).toBe("storage-banner");
    expect(status?.textContent).toBe("");
    expect(status?.children).toHaveLength(0);
  });

  it.each([
    ["QuotaExceededError", "This browser's storage is full, so your progress cannot be saved here."],
    ["SecurityError", "Storage is turned off in this browser, so your progress cannot be saved here."],
    ["Other", "Your progress could not be saved in this browser."],
  ])("says why a save failed (%s) and points to the progress file", (name, words) => {
    const storage = new MemoryStorage();
    const { status, store } = banner(storage);
    storage.failWrites = namedError(name);
    act(() => store.setItem("completedLessons", "m1", true));
    expect(status?.textContent).toBe(`${words} It lasts until you close this tab. Download a progress file to keep it.`);
    expect(status?.querySelector("a")?.getAttribute("href")).toMatch(/^\/progress\/?$/);
    expect(status?.querySelector("a")?.textContent).toBe("Download a progress file");
  });

  it("says so at once when storage is missing", () => {
    expect(banner(null).status?.textContent).toContain("Storage is turned off in this browser");
  });

  it("says saved data could not be read, and that the course started fresh", () => {
    const storage = new MemoryStorage();
    storage.items.set(PROGRESS_STORAGE_KEY, "{oops");
    const { status, store } = banner(storage);
    expect(status?.textContent).toBe("The progress saved in this browser could not be read, so the course started fresh. Your next change replaces it.");
    expect(storage.items.get(PROGRESS_STORAGE_KEY)).toBe("{oops");
    act(() => store.setItem("doneSteps", "m1-s1", true));
    expect(status?.textContent).toBe("");
  });

  it("counts the saved items the course no longer has, and says they stay saved and stay out of a download", () => {
    const storage = new MemoryStorage();
    storage.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(WITH_UNKNOWN));
    const { status, store } = banner(storage);
    expect(status?.textContent).toBe(
      "Your saved progress names 4 items this course no longer has. They stay saved in this browser and are left out of a downloaded file.",
    );
    expect(store.snapshot().state).toEqual(WITH_UNKNOWN);
    act(() => store.replace({ ...TYPICAL, doneSteps: ["old-s1"] }));
    expect(status?.textContent).toBe(
      "Your saved progress names 1 item this course no longer has. It stays saved in this browser and is left out of a downloaded file.",
    );
  });

  it("shows a failed save and unknown items together", () => {
    const storage = new MemoryStorage();
    storage.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(WITH_UNKNOWN));
    const { status, store } = banner(storage);
    storage.failWrites = namedError("QuotaExceededError");
    act(() => store.setItem("doneSteps", "m1-s2", true));
    expect(status?.querySelectorAll("p")).toHaveLength(2);
  });
});
