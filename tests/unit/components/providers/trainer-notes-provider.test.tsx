// @vitest-environment jsdom
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TRAINER_NOTES_KEY, TrainerNotesProvider, useTrainerNotes } from "@/components/providers/trainer-notes-provider";
import { createStoredFlag } from "@/lib/stored-flag";
import { MemoryStorage, namedError } from "../../../fixtures/memory-storage";
import { button, cleanup, click, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.removeItem(TRAINER_NOTES_KEY);
});

function Switch() {
  const { on, toggle } = useTrainerNotes();
  return (
    <button type="button" aria-pressed={on} onClick={toggle}>
      {on ? "on" : "off"}
    </button>
  );
}

const storageEvent = (key: string | null): void => act(() => void window.dispatchEvent(new StorageEvent("storage", { key })));

function mount(storage: MemoryStorage) {
  const flag = createStoredFlag(TRAINER_NOTES_KEY, () => storage);
  const page = render(
    <TrainerNotesProvider flag={flag}>
      <Switch />
    </TrainerNotesProvider>,
  );
  return { page, flag };
}

describe("TrainerNotesProvider", () => {
  it("keeps the switch under this site's own key", () => {
    expect(TRAINER_NOTES_KEY).toBe("classhuman-fsad:trainer-notes:v1");
  });

  it("is off on the server whatever the browser saved, and reads storage once mounted", () => {
    const storage = new MemoryStorage();
    storage.items.set(TRAINER_NOTES_KEY, "on");
    const flag = createStoredFlag(TRAINER_NOTES_KEY, () => storage);
    const onServer = renderToStaticMarkup(
      <TrainerNotesProvider flag={flag}>
        <Switch />
      </TrainerNotesProvider>,
    );
    expect(onServer).toBe('<button type="button" aria-pressed="false">off</button>');
    expect(mount(storage).page.textContent).toBe("on");
  });

  it("is off until the reader turns it on", () => {
    expect(mount(new MemoryStorage()).page.textContent).toBe("off");
  });

  it("puts no element of its own around the page", () => {
    const { page } = mount(new MemoryStorage());
    expect(page.innerHTML).toBe('<button type="button" aria-pressed="false">off</button>');
  });

  it("turns on and off, and remembers each change", () => {
    const storage = new MemoryStorage();
    const { page } = mount(storage);
    click(button(page, "off"));
    expect(page.textContent).toBe("on");
    expect([...storage.items]).toEqual([[TRAINER_NOTES_KEY, "on"]]);
    click(button(page, "on"));
    expect(page.textContent).toBe("off");
    expect([...storage.items]).toEqual([[TRAINER_NOTES_KEY, "off"]]);
  });

  it("still switches for the visit where storage refuses the write", () => {
    const storage = new MemoryStorage();
    const { page } = mount(storage);
    storage.failWith = namedError("SecurityError");
    click(button(page, "off"));
    expect(page.textContent).toBe("on");
  });

  it("follows another tab's write to its own key and a cleared storage, and ignores every other key", () => {
    const storage = new MemoryStorage();
    const { page } = mount(storage);
    storage.items.set(TRAINER_NOTES_KEY, "on");
    storageEvent("some-other-key");
    storageEvent("classhuman-fsad:progress:v1");
    expect(page.textContent).toBe("off");
    storageEvent(TRAINER_NOTES_KEY);
    expect(page.textContent).toBe("on");
    storage.items.delete(TRAINER_NOTES_KEY);
    storageEvent(null);
    expect(page.textContent).toBe("off");
  });

  it("stops following other tabs once it's gone", () => {
    const { flag } = mount(new MemoryStorage());
    const load = vi.spyOn(flag, "load");
    cleanup();
    window.dispatchEvent(new StorageEvent("storage", { key: TRAINER_NOTES_KEY }));
    expect(load).not.toHaveBeenCalled();
  });

  it("makes its own flag over this browser's storage", () => {
    window.localStorage.setItem(TRAINER_NOTES_KEY, "on");
    const page = render(
      <TrainerNotesProvider>
        <Switch />
      </TrainerNotesProvider>,
    );
    expect(page.textContent).toBe("on");
    click(button(page, "on"));
    expect(window.localStorage.getItem(TRAINER_NOTES_KEY)).toBe("off");
  });

  it("refuses the hook used outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderToStaticMarkup(<Switch />)).toThrow(/TrainerNotesProvider/);
  });
});
