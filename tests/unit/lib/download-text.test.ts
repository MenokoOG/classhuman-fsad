// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadText } from "@/lib/download-text";

afterEach(() => vi.restoreAllMocks());

describe("downloadText", () => {
  it("offers the text as a named file and frees the blob URL", () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:test";
    });
    URL.revokeObjectURL = vi.fn();
    const clicked: { download: string; href: string }[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push({ download: this.download, href: this.href });
    });
    downloadText("fsad-progress-2026-12-31.md", "# hi", "text/markdown;charset=utf-8");
    expect(clicked).toEqual([{ download: "fsad-progress-2026-12-31.md", href: "blob:test" }]);
    expect(blobs[0]?.type).toBe("text/markdown;charset=utf-8");
    expect(blobs[0]?.size).toBe(4);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
    expect(document.querySelector("a")).toBeNull();
  });
});
