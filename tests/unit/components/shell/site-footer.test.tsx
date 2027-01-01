// @vitest-environment jsdom
import "./support/next-links";
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineProvider } from "@/components/providers/offline-provider";
import { TRAINER_NOTES_KEY, TrainerNotesProvider } from "@/components/providers/trainer-notes-provider";
import { COPYRIGHT_LINE, LICENSE_LINE, SiteFooter } from "@/components/shell/site-footer";
import { createStoredFlag } from "@/lib/stored-flag";
import { MemoryStorage } from "../../../fixtures/memory-storage";
import { FakeContainer, FakeWorker } from "../../../helpers/fake-service-worker";
import { button, cleanup, click, render } from "../../../helpers/render";
import { offline, settle } from "./support/offline";
import { course, plain } from "./support/real-course";
import { staticDom, textOf } from "./support/static-dom";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Notes({ children }: { readonly children: ReactNode }) {
  return <TrainerNotesProvider flag={createStoredFlag(TRAINER_NOTES_KEY, () => new MemoryStorage())}>{children}</TrainerNotesProvider>;
}

const footer = (): HTMLElement =>
  staticDom(
    <OfflineProvider controller={offline(undefined)}>
      <Notes>
        <SiteFooter />
      </Notes>
    </OfflineProvider>,
  );

describe("SiteFooter", () => {
  it("is 1 footer that shows the copyright line, then the license line", () => {
    const page = footer();
    expect(page.querySelectorAll("footer")).toHaveLength(1);
    const lines = [...page.querySelectorAll("footer p")].map((line) => textOf(line));
    expect(lines.slice(0, 2)).toEqual(["Copyright 2026 classHuman AI LLC.", "Code and course content are licensed under the Apache License, Version 2.0."]);
    expect(textOf(page)).not.toMatch(/all rights reserved/i);
  });

  it("uses the 2 lines word for word as the about page has them", () => {
    const paragraphs = course.pages.about.blocks.flatMap((block) => (block.kind === "paragraph" ? [plain(block.text)] : []));
    expect(paragraphs).toContain(COPYRIGHT_LINE);
    expect(paragraphs).toContain(LICENSE_LINE);
    expect(paragraphs.indexOf(LICENSE_LINE)).toBe(paragraphs.indexOf(COPYRIGHT_LINE) + 1);
  });

  it("links the about page, and leaves the note about the companies to that page", () => {
    const page = footer();
    const links = [...page.querySelectorAll("footer a")].map((link) => [link.textContent, link.getAttribute("href")]);
    expect(links).toEqual([["About this course and the companies it names", "/about/"]]);
    expect(textOf(page)).not.toContain("endorse");
  });

  it("holds the offline status line and the trainer notes switch", () => {
    const page = footer();
    expect(page.querySelectorAll("footer [role=status]")).toHaveLength(1);
    expect([...page.querySelectorAll("footer button")].map((each) => each.textContent)).toEqual(["Trainer notes: off"]);
  });

  it("reports the worker and turns the notes on, once it runs in the browser", async () => {
    const container = new FakeContainer();
    const worker = new FakeWorker("installing");
    container.registration.installing = worker;
    const page = render(
      <OfflineProvider controller={offline(container)}>
        <Notes>
          <SiteFooter />
        </Notes>
      </OfflineProvider>,
    );
    await settle();
    expect(page.querySelector("[role=status]")?.textContent).toBe("Saving the course on this device for offline use.");
    act(() => worker.become("activated"));
    expect(page.querySelector("[role=status]")?.textContent).toBe("Ready to use offline.");
    click(button(page, "Trainer notes: off"));
    expect(button(page, "Trainer notes: on")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps its lines, its link and the switch when the offline status fails", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // No offline provider, so the status line throws.
    const page = render(
      <Notes>
        <SiteFooter />
      </Notes>,
    );
    expect(page.querySelector("[role=alert]")?.textContent).toBe("The offline status stopped working. The rest of the course still works. Reload the page to try again.");
    expect(textOf(page)).toContain(COPYRIGHT_LINE);
    expect(page.querySelector('a[href="/about/"]')).not.toBeNull();
    expect(button(page, "Trainer notes: off")).toBeDefined();
    expect(spy.mock.calls.filter((call) => call[0] === "[fsad]")).toEqual([["[fsad]", { unit: "offline", route: window.location.pathname, code: "Error" }]]);
  });

  it("keeps its lines, its link and the offline status when the trainer notes switch fails", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // No trainer notes provider, so the switch throws.
    const page = render(
      <OfflineProvider controller={offline(undefined)}>
        <SiteFooter />
      </OfflineProvider>,
    );
    expect(page.querySelector("[role=alert]")?.textContent).toBe("The trainer notes switch stopped working. The rest of the course still works. Reload the page to try again.");
    expect(textOf(page)).toContain(COPYRIGHT_LINE);
    expect(page.querySelector('a[href="/about/"]')).not.toBeNull();
    expect(page.querySelectorAll("footer [role=status]")).toHaveLength(1);
    expect(spy.mock.calls.filter((call) => call[0] === "[fsad]")).toEqual([["[fsad]", { unit: "trainer-notes", route: window.location.pathname, code: "Error" }]]);
  });
});
