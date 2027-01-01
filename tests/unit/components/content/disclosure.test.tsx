// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Disclosure } from "@/components/content/disclosure";
import { Reveal } from "@/components/content/reveal";
import { TrainerNotesProvider } from "@/components/providers/trainer-notes-provider";
import { createStoredFlag, type StoredFlag } from "@/lib/stored-flag";
import { MemoryStorage } from "../../../fixtures/memory-storage";
import { cleanup, render } from "../../../helpers/render";
import { blockOf, dom, everyBlockLesson, markup } from "./support/render-content";

afterEach(cleanup);

const KEY = "classhuman-fsad:trainer-notes:v1";
function flagOver(saved: "on" | "off" | null): StoredFlag {
  const storage = new MemoryStorage();
  if (saved) storage.items.set(KEY, saved);
  return createStoredFlag(KEY, () => storage);
}
const page = (flag: StoredFlag): HTMLDetailsElement => {
  const container = render(
    <TrainerNotesProvider flag={flag}>
      <Disclosure className="fix" summary="If it fails">
        <p>Read the error.</p>
      </Disclosure>
    </TrainerNotesProvider>,
  );
  return container.querySelector("details") as HTMLDetailsElement;
};

describe("Disclosure", () => {
  it("is a native details with a summary, closed as the server writes it", () => {
    expect(
      markup(
        <Disclosure className="fix" summary="If it fails">
          <p>Read the error.</p>
        </Disclosure>,
      ),
    ).toBe('<details class="fix"><summary>If it fails</summary><p>Read the error.</p></details>');
  });

  it("stays closed on load while trainer notes are off", () => {
    expect(page(flagOver(null)).open).toBe(false);
    expect(page(flagOver("off")).open).toBe(false);
  });

  it("opens on load when trainer notes are on, and can still be closed", () => {
    const flag = flagOver("on");
    const details = page(flag);
    expect(details.open).toBe(true);
    act(() => {
      details.open = false;
    });
    expect(details.open).toBe(false);
    // An unrelated render doesn't open it again.
    act(() => flag.load());
    expect(details.open).toBe(false);
  });

  it("opens when the switch turns on, and isn't closed when it turns off", () => {
    const flag = flagOver(null);
    const details = page(flag);
    act(() => flag.set(true));
    expect(details.open).toBe(true);
    act(() => flag.set(false));
    expect(details.open).toBe(true);
    act(() => {
      details.open = false;
    });
    act(() => flag.set(true));
    expect(details.open).toBe(true);
  });

  it("can be opened by hand while trainer notes are off, and stays open", () => {
    const flag = flagOver(null);
    const details = page(flag);
    act(() => {
      details.open = true;
    });
    act(() => flag.load());
    expect(details.open).toBe(true);
  });
});

describe("Reveal", () => {
  const lesson = everyBlockLesson();

  it("puts the label and the question in the summary, and the answer under it", () => {
    const host = dom(<Reveal block={blockOf(lesson.teach, "reveal")} />);
    const details = host.querySelector("details");
    expect(details?.className).toBe("reveal");
    expect(details?.hasAttribute("open")).toBe(false);
    expect(details?.querySelector("summary")?.textContent).toBe("Self-check: Why does the check run before the fix?");
    expect(details?.querySelector("summary strong")?.textContent).toBe("Self-check:");
    expect(details?.querySelector("p")?.textContent).toBe("One line of inline text.");
  });

  it('labels the other kind "Try first:"', () => {
    const host = dom(<Reveal block={blockOf(lesson.steps, "reveal")} />);
    expect(host.querySelector("summary")?.textContent).toBe("Try first: What does it print?");
    expect(host.querySelector("details > p code")?.textContent).toBe("1 passed");
  });
});
