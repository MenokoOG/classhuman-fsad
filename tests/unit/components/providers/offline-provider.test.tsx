// @vitest-environment jsdom
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineProvider, useOffline } from "@/components/providers/offline-provider";
import { createOfflineController, type OfflineController } from "@/offline/register-service-worker";
import { asContainer, FakeContainer, FakeWorker } from "../../../helpers/fake-service-worker";
import { waitFor } from "../../../helpers/progress";
import { button, cleanup, click, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

function offline(container: FakeContainer | undefined, reload = vi.fn()): OfflineController {
  return createOfflineController({
    enabled: true, reload, onError: vi.fn(),
    getContainer: () => (container ? asContainer(container) : undefined),
    scriptUrl: "/classhuman-fsad/sw.js", scope: "/classhuman-fsad/",
  });
}

function State() {
  const { status, updateReady, applyUpdate } = useOffline();
  return (
    <>
      <p>{`${status} ${updateReady ? "update" : "current"}`}</p>
      <button type="button" onClick={applyUpdate}>
        Update
      </button>
    </>
  );
}

function mount(controller?: OfflineController): HTMLElement {
  return render(
    <OfflineProvider controller={controller}>
      <State />
    </OfflineProvider>,
  );
}

const shown = (page: HTMLElement): string | null | undefined => page.querySelector("p")?.textContent;
const settle = () => act(async () => void (await Promise.resolve()));

describe("OfflineProvider", () => {
  it("shows the controller's first state on the server and registers nothing there", () => {
    const container = new FakeContainer();
    const onServer = renderToStaticMarkup(
      <OfflineProvider controller={offline(container)}>
        <State />
      </OfflineProvider>,
    );
    expect(onServer).toContain("<p>pending current</p>");
    expect(container.calls).toEqual([]);
  });

  it("registers once it has mounted, and goes from pending to ready", async () => {
    const container = new FakeContainer();
    const worker = new FakeWorker("installing");
    container.registration.installing = worker;
    const page = mount(offline(container));
    expect(shown(page)).toBe("pending current");
    await settle();
    expect(container.calls).toEqual([{ url: "/classhuman-fsad/sw.js", scope: "/classhuman-fsad/" }]);
    expect(shown(page)).toBe("pending current");
    act(() => worker.become("activated"));
    expect(shown(page)).toBe("ready current");
  });

  it("reports a browser with no service workers", () => {
    expect(shown(mount(offline(undefined)))).toBe("unsupported current");
  });

  it("reports a registration that failed", async () => {
    const container = new FakeContainer();
    container.rejectWith = new Error("no");
    const page = mount(offline(container));
    await waitFor(() => expect(shown(page)).toBe("failed current"));
  });

  it("reports a waiting version, and applies it only when asked", async () => {
    const container = new FakeContainer();
    const old = new FakeWorker("activated");
    container.controller = old;
    container.registration.active = old;
    const reload = vi.fn();
    const page = mount(offline(container, reload));
    await settle();
    expect(shown(page)).toBe("ready current");

    const next = new FakeWorker("installing");
    container.registration.installing = next;
    act(() => {
      container.registration.emit("updatefound");
      next.become("installed");
    });
    container.registration.waiting = next;
    expect(shown(page)).toBe("ready update");
    expect(next.messages).toEqual([]);

    click(button(page, "Update"));
    expect(next.messages).toEqual([{ type: "SKIP_WAITING" }]);
    expect(reload).not.toHaveBeenCalled();
    act(() => container.emit("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("refuses the hook used outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderToStaticMarkup(<State />)).toThrow(/OfflineProvider/);
  });
});

describe("OfflineProvider's own controller", () => {
  it("stays off outside a production build", async () => {
    const container = new FakeContainer();
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
    const page = mount();
    await settle();
    expect(shown(page)).toBe("off current");
    expect(container.calls).toEqual([]);
  });

  it("registers the worker under the base path in a production build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const container = new FakeContainer();
    const active = new FakeWorker("activated");
    container.registration.active = active;
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
    const page = mount();
    await settle();
    expect(container.calls).toEqual([{ url: "/classhuman-fsad/sw.js", scope: "/classhuman-fsad/" }]);
    expect(shown(page)).toBe("ready current");
  });

  it("says unsupported where the browser has no service workers", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect("serviceWorker" in navigator).toBe(false);
    expect(shown(mount())).toBe("unsupported current");
  });

  it("logs a failed registration by its code", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const container = new FakeContainer();
    container.rejectWith = new Error("the reader's private path");
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
    const page = mount();
    await waitFor(() => expect(shown(page)).toBe("failed current"));
    expect(spy.mock.calls).toEqual([["[fsad]", { unit: "offline", route: window.location.pathname, code: "REGISTER_FAILED" }]]);
  });
});
