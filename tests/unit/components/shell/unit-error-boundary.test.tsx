// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnitErrorBoundary } from "@/components/shell/unit-error-boundary";
import { cleanup, render } from "../../../helpers/render";

/** The path the router reports. A test moves to another page by changing it and drawing again. */
const route = vi.hoisted(() => ({ path: "/lessons/m1/" as string | null }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  route.path = "/lessons/m1/";
});

function Broken(): ReactNode {
  throw new RangeError("step m1-s1 was ticked");
}

describe("UnitErrorBoundary", () => {
  it("shows its children when nothing fails", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <UnitErrorBoundary unit="content">
        <p>The lesson</p>
      </UnitErrorBoundary>,
    );
    expect(page.innerHTML).toBe("<p>The lesson</p>");
    expect(spy).not.toHaveBeenCalled();
  });

  it("shows what stopped, logs a code, and leaves the rest of the page alone", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <>
        <UnitErrorBoundary unit="progress">
          <Broken />
        </UnitErrorBoundary>
        <UnitErrorBoundary unit="content">
          <p>Still here</p>
        </UnitErrorBoundary>
      </>,
    );
    expect(page.querySelectorAll("[role=alert]")).toHaveLength(1);
    expect(page.querySelector("[role=alert]")?.textContent).toBe("The progress display stopped working. The rest of the course still works. Reload the page to try again.");
    expect(page.textContent).toContain("Still here");
    const entries = spy.mock.calls.filter((call) => call[0] === "[fsad]");
    expect(entries).toEqual([["[fsad]", { unit: "progress", route: window.location.pathname, code: "RangeError" }]]);
  });

  it("never puts the error's own words on the page or in its log entry", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <UnitErrorBoundary unit="progress-file">
        <Broken />
      </UnitErrorBoundary>,
    );
    expect(page.textContent).not.toContain("m1-s1");
    expect(JSON.stringify(spy.mock.calls.filter((call) => call[0] === "[fsad]"))).not.toContain("m1-s1");
  });

  it.each([
    ["content", "This page"],
    ["progress", "The progress display"],
    ["progress-file", "The progress file tools"],
    ["offline", "The offline status"],
    ["trainer-notes", "The trainer notes switch"],
  ] as const)("names the %s unit in plain words", (unit, words) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <UnitErrorBoundary unit={unit}>
        <Broken />
      </UnitErrorBoundary>,
    );
    expect(page.textContent).toBe(`${words} stopped working. The rest of the course still works. Reload the page to try again.`);
  });

  it("puts the message for a whole page inside a main with the id the skip link points at", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <UnitErrorBoundary unit="content">
        <Broken />
      </UnitErrorBoundary>,
    );
    expect(page.querySelectorAll("main#main > [role=alert]")).toHaveLength(1);
    const part = render(
      <UnitErrorBoundary unit="progress">
        <Broken />
      </UnitErrorBoundary>,
    );
    expect(part.querySelector("main")).toBeNull();
  });

  it("shows what it's handed in place of the message, for a part that sits where a block can't", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <a href="#m1">
        <UnitErrorBoundary unit="progress" fallback={<span>Lesson 1</span>}>
          <Broken />
        </UnitErrorBoundary>
      </a>,
    );
    expect(page.innerHTML).toBe('<a href="#m1"><span>Lesson 1</span></a>');
    expect(spy.mock.calls.filter((call) => call[0] === "[fsad]")).toHaveLength(1);
  });
});

describe("UnitErrorBoundary, after a move to another page", () => {
  let broken = true;
  function Page(): ReactNode {
    if (broken) throw new RangeError("step m1-s1 was ticked");
    return <p>The next page</p>;
  }
  const tree = () => (
    <UnitErrorBoundary unit="content">
      <Page />
    </UnitErrorBoundary>
  );

  it("tries again, so one fault doesn't break every page reached by a link", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    broken = true;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(tree()));
    expect(host.querySelector("[role=alert]")?.textContent).toContain("This page stopped working.");

    // The fault is gone, but the reader is still on the same page: the message stays until they move or reload.
    broken = false;
    act(() => root.render(tree()));
    expect(host.querySelector("[role=alert]")).not.toBeNull();

    route.path = "/about/";
    act(() => root.render(tree()));
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(host.textContent).toBe("The next page");
    act(() => root.unmount());
    host.remove();
  });

  it("shows the message again when the page it moved to fails too", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    broken = true;
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(tree()));
    route.path = "/about/";
    act(() => root.render(tree()));
    expect(host.querySelector("[role=alert]")?.textContent).toContain("This page stopped working.");
    expect(spy.mock.calls.filter((call) => call[0] === "[fsad]")).toHaveLength(2);
    act(() => root.unmount());
  });
});
