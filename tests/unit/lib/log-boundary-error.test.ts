// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { type BoundaryUnit, errorCode, logBoundaryError } from "@/lib/log-boundary-error";
import { namedError } from "../../fixtures/memory-storage";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("logBoundaryError", () => {
  it("logs the unit, the route and a code, and nothing else", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    window.history.replaceState(null, "", "/classhuman-fsad/progress/?secret=1#frag");
    const entry = { unit: "progress-file", route: "/classhuman-fsad/progress/", code: "CHECKSUM_MISMATCH" };
    expect(logBoundaryError("progress-file", "CHECKSUM_MISMATCH")).toEqual(entry);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("[fsad]", entry);
  });

  it("replaces a code that isn't a plain name, so no student text reaches the log", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(logBoundaryError("progress", "step m1-s1 was ticked; DROP", "/x/")).toEqual({ unit: "progress", route: "/x/", code: "UNKNOWN" });
    expect(JSON.stringify(spy.mock.calls)).not.toContain("m1-s1");
  });

  it("takes each of the 5 units", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const units: readonly BoundaryUnit[] = ["content", "progress", "progress-file", "offline", "trainer-notes"];
    expect(units.map((unit) => logBoundaryError(unit, "E", "/").unit)).toEqual(units);
  });

  it("names the build as the route where there's no window", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("window", undefined);
    expect(logBoundaryError("content", "ContentErrors").route).toBe("(build)");
  });
});

describe("errorCode", () => {
  it("takes a code from an error's class name, never from its message", () => {
    expect(errorCode(new TypeError("the student typed hunter2"))).toBe("TypeError");
    expect(errorCode(namedError("has spaces"))).toBe("UNKNOWN");
    expect(errorCode("a string")).toBe("UNKNOWN");
  });
});
