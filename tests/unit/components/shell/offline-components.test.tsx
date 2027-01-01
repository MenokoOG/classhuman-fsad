// @vitest-environment jsdom
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineProvider } from "@/components/providers/offline-provider";
import { OfflineStatus } from "@/components/shell/offline-status";
import { UpdatePrompt } from "@/components/shell/update-prompt";
import { FakeContainer, FakeWorker } from "../../../helpers/fake-service-worker";
import { waitFor } from "../../../helpers/progress";
import { button, cleanup, click, render } from "../../../helpers/render";
import { offline, settle } from "./support/offline";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("OfflineStatus", () => {
  it("says the course is being saved, then that it is ready", async () => {
    const container = new FakeContainer();
    const worker = new FakeWorker("installing");
    container.registration.installing = worker;
    const page = render(
      <OfflineProvider controller={offline(container)}>
        <OfflineStatus />
      </OfflineProvider>,
    );
    await settle();
    expect(page.querySelector("[role=status]")?.textContent).toBe("Saving the course on this device for offline use.");
    act(() => worker.become("activated"));
    expect(page.textContent).toBe("Ready to use offline.");
  });

  it("says so where offline use is not available, and when the browser goes offline", async () => {
    const page = render(
      <OfflineProvider controller={offline(undefined)}>
        <OfflineStatus />
      </OfflineProvider>,
    );
    await settle();
    expect(page.textContent).toBe("Offline use is not available in this browser. The course works while you are online.");
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(page.textContent).toBe("You are offline. Offline use is not available in this browser. The course works while you are online.");
    onLine.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event("online")));
    expect(page.textContent).not.toContain("You are offline.");
  });

  it("says a failed install plainly", async () => {
    const container = new FakeContainer();
    container.rejectWith = new Error("no");
    const page = render(
      <OfflineProvider controller={offline(container)}>
        <OfflineStatus />
      </OfflineProvider>,
    );
    await waitFor(() => expect(page.textContent).toBe("The course could not be saved for offline use. It works while you are online."));
  });

  it("is an empty status line while the worker is off, as it is outside a production build", () => {
    const page = render(
      <OfflineProvider>
        <OfflineStatus />
        <UpdatePrompt />
      </OfflineProvider>,
    );
    expect(page.textContent).toBe("");
    expect(page.querySelectorAll("[role=status]")).toHaveLength(2);
  });

  it("assumes the browser is online on the server", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const html = renderToStaticMarkup(
      <OfflineProvider controller={offline(undefined)}>
        <OfflineStatus />
      </OfflineProvider>,
    );
    expect(html).not.toContain("You are offline.");
  });

  it("refuses to render outside an offline provider", () => {
    expect(() => renderToStaticMarkup(<OfflineStatus />)).toThrow(/OfflineProvider/);
    expect(() => renderToStaticMarkup(<UpdatePrompt />)).toThrow(/OfflineProvider/);
  });
});

describe("UpdatePrompt", () => {
  it("is an empty live region until a new version waits, then reloads when asked", async () => {
    const container = new FakeContainer();
    const old = new FakeWorker("activated");
    container.controller = old;
    container.registration.active = old;
    const reload = vi.fn();
    const page = render(
      <OfflineProvider controller={offline(container, reload)}>
        <UpdatePrompt />
      </OfflineProvider>,
    );
    await settle();
    expect(page.querySelector("[role=status]")?.textContent).toBe("");

    const next = new FakeWorker("installing");
    container.registration.installing = next;
    act(() => {
      container.registration.emit("updatefound");
      next.become("installed");
    });
    container.registration.waiting = next;
    expect(page.querySelector("[role=status] p")?.textContent).toBe("A new version of the course is ready. Your saved progress stays. Reload to update");
    expect(reload).not.toHaveBeenCalled();
    click(button(page, "Reload to update"));
    expect(next.messages).toEqual([{ type: "SKIP_WAITING" }]);
    act(() => container.emit("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("says nothing about an exam: this course has none", async () => {
    const container = new FakeContainer();
    const old = new FakeWorker("activated");
    container.controller = old;
    container.registration.active = old;
    container.registration.waiting = new FakeWorker("installed");
    const page = render(
      <OfflineProvider controller={offline(container)}>
        <UpdatePrompt />
      </OfflineProvider>,
    );
    await settle();
    expect(page.textContent).toContain("A new version of the course is ready.");
    expect(page.textContent).not.toMatch(/exam/i);
  });
});
