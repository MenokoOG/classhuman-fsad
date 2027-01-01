// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import NotFound, { metadata as notFoundMetadata } from "@/app/not-found";
import OfflinePage, { metadata as offlineMetadata } from "@/app/offline/page";
import { headingLevels, hrefs, pageDom, texts } from "./support/render-page";

describe("the offline page", () => {
  const page = pageDom(<OfflinePage />);

  it("is titled Offline, and asks search engines to leave it out", () => {
    expect(offlineMetadata).toEqual({ title: "Offline", robots: { index: false } });
  });

  it("says the page isn't saved, and that the lessons and progress still work", () => {
    expect(texts(page, "main h1")).toEqual(["You are offline"]);
    expect(texts(page, "main p")).toEqual(["This page is not saved on this device. Every lesson and your progress still work offline."]);
    expect(headingLevels(page)).toEqual([1]);
  });

  it("links the course home, under the site header", () => {
    expect(page.querySelectorAll("header.site-header")).toHaveLength(1);
    expect(page.querySelectorAll("main#main")).toHaveLength(1);
    expect([...page.querySelectorAll("main a")].map((link) => [link.textContent, link.getAttribute("href")])).toEqual([["Go to the course home", "/"]]);
  });
});

describe("the not-found page", () => {
  const page = pageDom(<NotFound />);

  it("is titled Page not found", () => {
    expect(notFoundMetadata).toEqual({ title: "Page not found" });
  });

  it("says the page isn't part of the course", () => {
    expect(texts(page, "main h1")).toEqual(["Page not found"]);
    expect(texts(page, "main p")).toEqual(["That page isn't part of the course."]);
    expect(headingLevels(page)).toEqual([1]);
  });

  it("links the course home and the list of stages and lessons", () => {
    expect(page.querySelectorAll("header.site-header")).toHaveLength(1);
    expect(page.querySelectorAll("main#main")).toHaveLength(1);
    expect(hrefs(page, "main a")).toEqual(["/", "/#path"]);
    expect(texts(page, "main a")).toEqual(["Go to the course home", "See the path and its lessons"]);
  });
});
