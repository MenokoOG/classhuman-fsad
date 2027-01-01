import { describe, expect, it } from "vitest";
import ProgressPage, { metadata } from "@/app/progress/page";
import { headingLevels, headingsInOrder, hrefs, pageDom, textOf, texts } from "../support/render-page";

const page = pageDom(<ProgressPage />);

describe("the progress page", () => {
  it("is titled Progress, and marks its own link in the header", () => {
    expect(metadata.title).toBe("Progress");
    expect(texts(page, "main h1")).toEqual(["Progress"]);
    expect(texts(page, "header.site-header [aria-current=page]")).toEqual(["Progress"]);
    expect(page.querySelectorAll("main#main")).toHaveLength(1);
  });

  it("says where progress lives before it shows any number", () => {
    expect(textOf(page.querySelector("main h1 + p"))).toBe("Your progress lives in this browser only. No account, and nothing is sent anywhere.");
  });

  it("counts lessons, steps and criteria against the course's totals", () => {
    expect(texts(page, "main .progress-summary li")).toEqual(["0 of 65 lessons done", "0 of 296 steps done", "0 of 187 criteria met"]);
  });

  it("has a section each to download, to bring back and to start over, in that order", () => {
    expect(texts(page, "main h2")).toEqual(["Download it", "Bring it back", "Start over"]);
    const sections = [...page.querySelectorAll("main > section")];
    expect(sections).toHaveLength(4);
    expect(sections.every((section) => page.querySelector(`#${section.getAttribute("aria-labelledby")}`) !== null)).toBe(true);
    expect(sections[1]?.querySelector("button")?.textContent).toBe("Download progress file");
    expect(sections[2]?.querySelector("input[type=file]")).not.toBeNull();
    expect(sections[3]?.querySelector("button")?.textContent).toBe("Reset progress");
  });

  it("has nothing to reset while no box is ticked", () => {
    expect(page.querySelector<HTMLButtonElement>("main > section:last-child button")?.disabled).toBe(true);
  });

  it("links the part of the explainer that documents the file", () => {
    expect(hrefs(page, "main a")).toEqual(["/how-it-works/#file-format"]);
    expect(texts(page, "main a")).toEqual(["See what the file holds"]);
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
  });
});
