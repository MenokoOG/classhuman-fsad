import { describe, expect, it } from "vitest";
import {
  aboutPath, examMapsPath, FILE_FORMAT_ANCHOR, fileFormatPath, filePath, finderPath, homePath,
  howItWorksPath, lessonPath, progressPath, stagePath, testedPath,
} from "@/lib/routes";

describe("routes", () => {
  it("gives each fixed page its path", () => {
    expect(homePath()).toBe("/");
    expect(examMapsPath()).toBe("/exam-maps/");
    expect(finderPath()).toBe("/find/");
    expect(testedPath()).toBe("/tested/");
    expect(aboutPath()).toBe("/about/");
    expect(progressPath()).toBe("/progress/");
    expect(howItWorksPath()).toBe("/how-it-works/");
  });

  it("builds stage and lesson paths from ids, with flat lesson routes", () => {
    expect(stagePath("wake-the-rookery")).toBe("/stages/wake-the-rookery/");
    expect(lessonPath("m1")).toBe("/lessons/m1/");
  });

  it("ends every page path with a slash", () => {
    const paths = [
      homePath(), stagePath("s"), lessonPath("m1"), examMapsPath(), finderPath(),
      testedPath(), aboutPath(), progressPath(), howItWorksPath(),
    ];
    for (const path of paths) expect(path).toMatch(/^\/.*\/$|^\/$/);
  });

  it("points a reference file at its anchor on the lesson page", () => {
    expect(filePath("w0", "f-w0-1")).toBe("/lessons/w0/#f-w0-1");
  });

  it("points at the file format section of the explainer", () => {
    expect(FILE_FORMAT_ANCHOR).toBe("file-format");
    expect(fileFormatPath()).toBe("/how-it-works/#file-format");
  });
});
