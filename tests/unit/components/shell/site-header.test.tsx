// @vitest-environment jsdom
import "./support/next-links";
import { describe, expect, it } from "vitest";
import { SiteHeader, type SitePage } from "@/components/shell/site-header";
import { staticDom } from "./support/static-dom";

const links = (page: HTMLElement): (string | null)[][] => [...page.querySelectorAll("a")].map((link) => [link.textContent, link.getAttribute("href")]);

describe("SiteHeader", () => {
  it("links the site name home, then the 7 pages in order", () => {
    expect(links(staticDom(<SiteHeader />))).toEqual([
      ["classHuman AI FSAD", "/"],
      ["Path", "/#path"],
      ["Exam map", "/exam-maps/"],
      ["Find a topic", "/find/"],
      ["Tested", "/tested/"],
      ["About", "/about/"],
      ["How it works", "/how-it-works/"],
      ["Progress", "/progress/"],
    ]);
  });

  it("is 1 header with 1 named nav, and the page links are a list", () => {
    const page = staticDom(<SiteHeader />);
    expect(page.querySelectorAll("header")).toHaveLength(1);
    expect([...page.querySelectorAll("nav")].map((nav) => nav.getAttribute("aria-label"))).toEqual(["Site"]);
    expect(page.querySelectorAll("nav ul > li > a")).toHaveLength(7);
  });

  it("marks no link as the current page on a page that isn't in the list", () => {
    expect(staticDom(<SiteHeader />).querySelectorAll("[aria-current]")).toHaveLength(0);
  });

  it.each([
    ["exam-maps", "Exam map"],
    ["finder", "Find a topic"],
    ["tested", "Tested"],
    ["about", "About"],
    ["how-it-works", "How it works"],
    ["progress", "Progress"],
  ] as const satisfies readonly (readonly [SitePage, string])[])("marks only the %s link as the current page", (current, label) => {
    const marked = [...staticDom(<SiteHeader current={current} />).querySelectorAll("[aria-current]")];
    expect(marked.map((link) => [link.textContent, link.getAttribute("aria-current")])).toEqual([[label, "page"]]);
  });
});
