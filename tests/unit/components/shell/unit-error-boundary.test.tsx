// @vitest-environment jsdom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnitErrorBoundary } from "@/components/shell/unit-error-boundary";
import { cleanup, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
  ] as const)("names the %s unit in plain words", (unit, words) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const page = render(
      <UnitErrorBoundary unit={unit}>
        <Broken />
      </UnitErrorBoundary>,
    );
    expect(page.textContent).toBe(`${words} stopped working. The rest of the course still works. Reload the page to try again.`);
  });
});
