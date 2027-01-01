import { describe, expect, it } from "vitest";
import { lessonIdOfFile, resolveLink } from "@/content/resolve-link";
import type { LinkTarget } from "@/content/types";

describe("resolveLink", () => {
  it.each<[LinkTarget, string]>([
    [{ kind: "https", url: "https://example.com/a?b=1#c" }, "https://example.com/a?b=1#c"],
    [{ kind: "lesson", lessonId: "c12" }, "/lessons/c12/"],
    [{ kind: "file", fileId: "f-w0-1" }, "/lessons/w0/#f-w0-1"],
    [{ kind: "file", fileId: "f-capstone-12" }, "/lessons/capstone/#f-capstone-12"],
    [{ kind: "page", pageId: "home", anchor: null }, "/"],
    [{ kind: "page", pageId: "home", anchor: "path" }, "/#path"],
    [{ kind: "page", pageId: "exam-maps", anchor: null }, "/exam-maps/"],
    [{ kind: "page", pageId: "exam-maps", anchor: "exam-aws" }, "/exam-maps/#exam-aws"],
    [{ kind: "page", pageId: "exam-maps", anchor: "exam-ms" }, "/exam-maps/#exam-ms"],
    [{ kind: "page", pageId: "exam-maps", anchor: "exam-google" }, "/exam-maps/#exam-google"],
    [{ kind: "page", pageId: "finder", anchor: null }, "/find/"],
    [{ kind: "page", pageId: "tested", anchor: null }, "/tested/"],
    [{ kind: "page", pageId: "about", anchor: null }, "/about/"],
    [{ kind: "page", pageId: "laws", anchor: null }, "/#rules"],
    [{ kind: "page", pageId: "setup", anchor: null }, "/#setup"],
    [{ kind: "page", pageId: "setup", anchor: "before-you-start" }, "/#before-you-start"],
  ])("resolves %j to %s", (target, href) => {
    expect(resolveLink(target)).toBe(href);
  });

  it("gives a bare anchor for a file on the page the link sits on", () => {
    expect(resolveLink({ kind: "file", fileId: "f-w0-1" }, "w0")).toBe("#f-w0-1");
    expect(resolveLink({ kind: "file", fileId: "f-w0-1" }, "w1")).toBe("/lessons/w0/#f-w0-1");
  });

  it("leaves every other target alone when it sits in a lesson", () => {
    expect(resolveLink({ kind: "lesson", lessonId: "w0" }, "w0")).toBe("/lessons/w0/");
    expect(resolveLink({ kind: "page", pageId: "about", anchor: null }, "w0")).toBe("/about/");
  });

  it("reads the lesson id out of a file id", () => {
    expect(lessonIdOfFile("f-setup-1")).toBe("setup");
    expect(lessonIdOfFile("f-c12-10")).toBe("c12");
  });
});
