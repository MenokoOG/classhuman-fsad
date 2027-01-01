// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProgressExport } from "@/components/progress/progress-export";
import * as download from "@/lib/download-text";
import { parseProgressFile } from "@/progress-file/parse-progress";
import type { ProgressStore } from "@/progress/progress-store";
import { MemoryStorage, namedError } from "../../../fixtures/memory-storage";
import { bytes, COURSE, hash, TYPICAL, WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, waitFor, WithProgress } from "../../../helpers/progress";
import { button, cleanup, click, render } from "../../../helpers/render";

const realCrypto = globalThis.crypto;
beforeEach(() => vi.setSystemTime(new Date(2026, 11, 31, 9, 0)));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.stubGlobal("crypto", realCrypto);
});

const page = (store: ProgressStore = makeStore()) =>
  render(
    <WithProgress store={store}>
      <ProgressExport />
    </WithProgress>,
  );
const status = (container: HTMLElement): string | null | undefined => container.querySelector("[role=status]")?.textContent;

describe("ProgressExport", () => {
  it("downloads a file, named by the local date, that reads back as the same progress", async () => {
    const saved = vi.spyOn(download, "downloadText").mockImplementation(() => undefined);
    const store = makeStore();
    store.replace(TYPICAL);
    const container = page(store);
    expect(status(container)).toBe("");
    click(button(container, "Download progress file"));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    const [name, text, type] = saved.mock.calls[0] ?? [];
    expect(name).toBe("fsad-progress-2026-12-31.md");
    expect(type).toBe("text/markdown;charset=utf-8");
    expect(text).toContain("appVersion: 0.1.0");
    expect(text).toContain("## Steps done\n\n- m1-s1\n- m2-s1\n");
    const parsed = await parseProgressFile(bytes(text ?? ""), { hash, course: COURSE });
    expect(parsed.ok && parsed.state).toEqual(TYPICAL);
    expect(status(container)).toBe("Made fsad-progress-2026-12-31.md. Look in your downloads folder.");
  });

  it("leaves out the ids the course doesn't have, so the file is one the site accepts", async () => {
    const saved = vi.spyOn(download, "downloadText").mockImplementation(() => undefined);
    const store = makeStore();
    store.replace(WITH_UNKNOWN);
    const container = page(store);
    click(button(container, "Download progress file"));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    const text = saved.mock.calls[0]?.[1] ?? "";
    expect(text).not.toMatch(/z-gone|m1-s9|old-s1/);
    const parsed = await parseProgressFile(bytes(text), { hash, course: COURSE });
    expect(parsed.ok && parsed.state).toEqual(TYPICAL);
    expect(store.snapshot().state).toEqual(WITH_UNKNOWN);
  });

  it("exports from memory when storage doesn't work", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const saved = vi.spyOn(download, "downloadText").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    storage.failWith = namedError("QuotaExceededError");
    const store = makeStore(storage);
    store.setItem("completedLessons", "m1", true);
    const container = page(store);
    click(button(container, "Download progress file"));
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
    expect(saved.mock.calls[0]?.[1]).toContain("## Completed lessons\n\n- m1\n");
  });

  it("says so when the file could not be made, and logs a code", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(download, "downloadText").mockImplementation(() => {
      throw new TypeError("blocked by the browser");
    });
    const container = page();
    click(button(container, "Download progress file"));
    await waitFor(() => expect(status(container)).toBe("The progress file could not be made. Nothing was downloaded."));
    expect(spy.mock.calls).toEqual([["[fsad]", { unit: "progress-file", route: window.location.pathname, code: "EXPORT_TypeError" }]]);
  });

  it("is off, with the reason, where Web Crypto is missing", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("crypto", {});
    const saved = vi.spyOn(download, "downloadText");
    const container = page();
    expect(button(container, "Download progress file")?.disabled).toBe(true);
    expect(container.querySelector(".notice")?.textContent).toContain("not opened over https");
    click(button(container, "Download progress file"));
    expect(saved).not.toHaveBeenCalled();
    expect(spy.mock.calls).toEqual([["[fsad]", { unit: "progress-file", route: window.location.pathname, code: "NO_WEB_CRYPTO" }]]);
  });

  it("shows no notice where Web Crypto works", () => {
    expect(page().querySelector(".notice")).toBeNull();
  });
});
