import { describe, expect, it } from "vitest";
import { BASE_PATH, SITE_NAME, withBasePath } from "@/lib/site-config";

describe("site constants", () => {
  it("holds the names the spec fixes", () => {
    expect(SITE_NAME).toBe("classHuman AI FSAD");
    expect(BASE_PATH).toBe("/classhuman-fsad");
  });
});

describe("withBasePath", () => {
  it("maps the root to the base path with a trailing slash", () => {
    expect(withBasePath("/")).toBe("/classhuman-fsad/");
  });

  it("prefixes an app-relative path", () => {
    expect(withBasePath("/progress/")).toBe(`${BASE_PATH}/progress/`);
  });

  it("rejects a path with no leading slash", () => {
    expect(() => withBasePath("progress")).toThrow(RangeError);
  });

  it("rejects a protocol-relative path", () => {
    expect(() => withBasePath("//evil.example/x")).toThrow(RangeError);
  });

  it("rejects an empty path", () => {
    expect(() => withBasePath("")).toThrow(RangeError);
  });
});
