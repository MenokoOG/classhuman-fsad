// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { TRAINER_NOTES_KEY, TrainerNotesProvider } from "@/components/providers/trainer-notes-provider";
import { TrainerNotesToggle } from "@/components/shell/trainer-notes-toggle";
import { createStoredFlag } from "@/lib/stored-flag";
import { MemoryStorage } from "../../../fixtures/memory-storage";
import { cleanup, click, render } from "../../../helpers/render";

afterEach(cleanup);

function mount(storage: MemoryStorage): HTMLElement {
  return render(
    <TrainerNotesProvider flag={createStoredFlag(TRAINER_NOTES_KEY, () => storage)}>
      <TrainerNotesToggle />
    </TrainerNotesProvider>,
  );
}

const state = (page: HTMLElement): (string | null | undefined)[] => {
  const toggle = page.querySelector("button");
  return [toggle?.textContent, toggle?.getAttribute("aria-pressed"), toggle?.getAttribute("type")];
};

describe("TrainerNotesToggle", () => {
  it("is a button that starts off, and says so in words and in its pressed state", () => {
    const page = mount(new MemoryStorage());
    expect(page.querySelectorAll("button")).toHaveLength(1);
    expect(state(page)).toEqual(["Trainer notes: off", "false", "button"]);
  });

  it("turns the notes on and off, and keeps the choice under the site's own key", () => {
    const storage = new MemoryStorage();
    const page = mount(storage);
    click(page.querySelector("button"));
    expect(state(page)).toEqual(["Trainer notes: on", "true", "button"]);
    expect(storage.items.get(TRAINER_NOTES_KEY)).toBe("on");
    click(page.querySelector("button"));
    expect(state(page)).toEqual(["Trainer notes: off", "false", "button"]);
    expect(storage.items.get(TRAINER_NOTES_KEY)).toBe("off");
    expect([...storage.items.keys()]).toEqual([TRAINER_NOTES_KEY]);
  });

  it("shows the saved choice once the browser has read it, and off on the server", () => {
    const storage = new MemoryStorage();
    storage.items.set(TRAINER_NOTES_KEY, "on");
    const onServer = renderToStaticMarkup(
      <TrainerNotesProvider flag={createStoredFlag(TRAINER_NOTES_KEY, () => storage)}>
        <TrainerNotesToggle />
      </TrainerNotesProvider>,
    );
    expect(onServer).toContain("Trainer notes: off");
    expect(state(mount(storage))).toEqual(["Trainer notes: on", "true", "button"]);
  });

  it("refuses to render outside a trainer notes provider", () => {
    expect(() => renderToStaticMarkup(<TrainerNotesToggle />)).toThrow(/TrainerNotesProvider/);
  });
});
