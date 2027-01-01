// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgressImport } from "@/components/progress/progress-import";
import { MAX_FILE_BYTES } from "@/progress-file/progress-file-format";
import { serializeProgress } from "@/progress-file/serialize-progress";
import type { ProgressStore } from "@/progress/progress-store";
import type { ProgressState } from "@/progress/progress-types";
import { MemoryStorage, namedError } from "../../../fixtures/memory-storage";
import { EMPTY, EXPORTED_AT, hash, TYPICAL } from "../../../fixtures/progress-samples";
import { APP_VERSION, makeStore, waitFor, WithProgress } from "../../../helpers/progress";
import { button, cleanup, click, render } from "../../../helpers/render";

const realCrypto = globalThis.crypto;
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.stubGlobal("crypto", realCrypto);
});

const NAME = "fsad-progress-2026-12-31.md";
const page = (store: ProgressStore = makeStore()) =>
  render(
    <WithProgress store={store}>
      <ProgressImport />
    </WithProgress>,
  );
const fileInput = (container: HTMLElement): HTMLInputElement => {
  const input = container.querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("no file input");
  return input;
};
const pick = async (container: HTMLElement, file: File | null): Promise<void> => {
  const input = fileInput(container);
  Object.defineProperty(input, "files", { configurable: true, value: file ? [file] : [] });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.resolve();
  });
};
const fileOf = (text: string | Uint8Array, name = NAME): File => new File([text as BlobPart], name, { type: "text/markdown" });
const write = (state: ProgressState): Promise<string> => serializeProgress(state, { appVersion: APP_VERSION, exportedAt: EXPORTED_AT, hash });
const goodFile = async (): Promise<File> => fileOf(await write(TYPICAL));
const withOneTick = (): ProgressStore => {
  const store = makeStore();
  store.setItem("completedLessons", "m2", true);
  return store;
};
const alertText = (container: HTMLElement): string | null | undefined => container.querySelector("[role=alert]")?.textContent;
const statusText = (container: HTMLElement): string | null | undefined => container.querySelector("[role=status]")?.textContent;

describe("ProgressImport", () => {
  it("asks for a progress file with a labelled file input", () => {
    const container = page();
    expect(container.querySelector("label.file-pick")?.textContent).toBe("Choose a progress file");
    expect(fileInput(container).accept).toBe(".md,text/markdown,text/plain");
    expect(statusText(container)).toBe("");
  });

  it("shows what a good file holds, and replaces progress only after the confirm", async () => {
    const store = withOneTick();
    const container = page(store);
    await pick(container, await goodFile());
    await waitFor(() => expect(container.querySelector("h3")?.textContent).toBe("Replace the progress in this browser?"));
    const confirm = container.querySelector(".confirm");
    expect(confirm?.getAttribute("role")).toBe("group");
    expect(confirm?.getAttribute("aria-labelledby")).toBe(container.querySelector("h3")?.id);
    expect(confirm?.textContent).toContain(`${NAME} holds 2 lessons done, 2 steps done and 1 criterion met. It was made on 2026-12-31.`);
    expect(confirm?.textContent).toContain("This browser holds 1 lesson done, 0 steps done and 0 criteria met.");
    expect(confirm?.querySelector("time")?.getAttribute("datetime")).toBe("2026-12-31T18:04:05.000Z");
    expect(document.activeElement).toBe(container.querySelector(".import-panel"));
    expect(store.snapshot().state.completedLessons).toEqual(["m2"]);

    click(button(container, "Replace my progress"));
    expect(store.snapshot().state).toEqual(TYPICAL);
    expect(statusText(container)).toBe("Progress restored from the file.");
    expect(container.querySelector(".confirm")).toBeNull();
    expect(document.activeElement).toBe(fileInput(container));
  });

  it("leaves everything unchanged on Cancel, and hands focus back to the file input", async () => {
    const store = withOneTick();
    const container = page(store);
    await pick(container, await goodFile());
    await waitFor(() => expect(button(container, "Cancel")).toBeDefined());
    click(button(container, "Cancel"));
    expect(container.querySelector(".confirm")).toBeNull();
    expect(statusText(container)).toBe("");
    expect(store.snapshot().state.completedLessons).toEqual(["m2"]);
    expect(document.activeElement).toBe(fileInput(container));
  });

  it("rejects a changed file with its message, as text, and leaves progress unchanged", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const store = withOneTick();
    const container = page(store);
    const text = (await write(TYPICAL)).replace("- m2-s1", "- m1-s2");
    await pick(container, fileOf(text, "<b>edited</b>.md"));
    await waitFor(() => expect(alertText(container)).toBeDefined());
    expect(alertText(container)).toBe(
      "<b>edited</b>.md was not used. This file was changed or damaged after it was downloaded. Download a new one from the browser that holds your progress.Your progress in this browser is unchanged.",
    );
    expect(container.querySelector("[role=alert] b")).toBeNull();
    expect(store.snapshot().state.completedLessons).toEqual(["m2"]);
    expect(fileInput(container).value).toBe("");
    expect(document.activeElement).toBe(container.querySelector(".import-panel"));
    expect(spy.mock.calls).toEqual([["[fsad]", { unit: "progress-file", route: window.location.pathname, code: "CHECKSUM_MISMATCH" }]]);
  });

  it("lists the unknown items of a file from a changed course, as text", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const container = page();
    await pick(container, fileOf(await write({ ...EMPTY, completedLessons: ["old-1", "old-2"] })));
    await waitFor(() => expect(container.querySelectorAll("[role=alert] li")).toHaveLength(2));
    expect([...container.querySelectorAll("[role=alert] li")].map((item) => item.textContent)).toEqual(["old-1", "old-2"]);
    expect(alertText(container)).toContain("This file names 2 items this course does not have.");
  });

  it("rejects a file from another course format", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const container = page();
    await pick(container, fileOf((await write(TYPICAL)).replace("format: fsad-progress", "format: other-progress")));
    await waitFor(() => expect(alertText(container)).toContain('its format is "other-progress"'));
  });

  it("rejects a file over 1 MB without reading it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const big = fileOf(new Uint8Array(MAX_FILE_BYTES + 1));
    const read = vi.spyOn(big, "arrayBuffer");
    const container = page();
    await pick(container, big);
    await waitFor(() => expect(alertText(container)).toContain("larger than 1 MB"));
    expect(read).not.toHaveBeenCalled();
  });

  it("says so when the browser cannot read the file", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const file = fileOf("x");
    vi.spyOn(file, "arrayBuffer").mockRejectedValue(new Error("gone"));
    const container = page();
    await pick(container, file);
    await waitFor(() => expect(alertText(container)).toContain("The browser could not read this file. Choose it again."));
    expect(spy.mock.calls.map((call) => (call[1] as { code: string }).code)).toEqual(["NOT_TEXT"]);
  });

  it("clears an old rejection when a good file is chosen next", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const container = page();
    await pick(container, fileOf("not a progress file"));
    await waitFor(() => expect(alertText(container)).toContain("does not start with a progress header"));
    await pick(container, await goodFile());
    await waitFor(() => expect(button(container, "Replace my progress")).toBeDefined());
    expect(alertText(container)).toBeUndefined();
  });

  it("doesn't claim a save that failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const storage = new MemoryStorage();
    const store = makeStore(storage);
    const container = page(store);
    await pick(container, await goodFile());
    await waitFor(() => expect(button(container, "Replace my progress")).toBeDefined());
    storage.failWrites = namedError("QuotaExceededError");
    click(button(container, "Replace my progress"));
    expect(statusText(container)).toBe("The file's progress is loaded for this visit, but it could not be saved in this browser.");
    expect(container.querySelector("[role=status]")?.className).toBe("notice");
    expect(store.snapshot().state).toEqual(TYPICAL);
  });

  it("is off, with the reason, where Web Crypto is missing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("crypto", {});
    const container = page();
    expect(fileInput(container).disabled).toBe(true);
    expect(container.querySelector(".notice")?.textContent).toContain("Download and upload are off");
    await pick(container, fileOf("x"));
    expect(alertText(container)).toBeUndefined();
  });

  it("ignores a change event with no file", async () => {
    const container = page();
    await pick(container, null);
    expect(container.querySelector(".import-panel")?.textContent).toBe("");
  });

  it("takes its result line away once progress changes again, so it never stands beside a newer state", async () => {
    const store = withOneTick();
    const container = page(store);
    await pick(container, await goodFile());
    await waitFor(() => expect(button(container, "Replace my progress")).toBeDefined());
    click(button(container, "Replace my progress"));
    expect(statusText(container)).toBe("Progress restored from the file.");
    act(() => store.reset());
    expect(statusText(container)).toBe("");
  });

  it("keeps its question open when progress changes somewhere else", async () => {
    const store = withOneTick();
    const container = page(store);
    await pick(container, await goodFile());
    await waitFor(() => expect(button(container, "Replace my progress")).toBeDefined());
    act(() => store.setItem("doneSteps", "m1-s2", true));
    expect(container.querySelector(".confirm")?.textContent).toContain("This browser holds 1 lesson done, 1 step done and 0 criteria met.");
  });
});
