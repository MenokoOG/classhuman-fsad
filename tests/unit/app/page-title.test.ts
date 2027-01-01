import { describe, expect, it } from "vitest";
import { pageTitle } from "@/app/_parts/page-title";
import { loadCourse } from "@/content/load-course";

const { pages } = loadCourse();

describe("pageTitle", () => {
  it("gives the title a page file has", () => {
    expect(pageTitle(pages.about)).toBe("Who made this");
    expect(pageTitle(pages.laws)).toBe("Five rules of the settlement");
  });

  it("stops the build, and names the file, for a page with no title", () => {
    expect(pages.setup.title).toBeNull();
    expect(() => pageTitle(pages.setup)).toThrow("content/pages/setup.md has no title");
  });
});
