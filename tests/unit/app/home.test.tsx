// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";
import { course, headingLevels, headingsInOrder, hrefs, lessons, pageDom, pageMarkup, plain, textOf, texts } from "./support/render-page";

const html = pageMarkup(<HomePage />);
const page = pageDom(<HomePage />);
const { home } = course;

describe("the home page", () => {
  it("has the site header, then 1 main the skip link lands on", () => {
    expect(page.querySelectorAll("header.site-header")).toHaveLength(1);
    expect(page.querySelectorAll("main#main")).toHaveLength(1);
    expect(page.querySelector("header.site-header [aria-current]")).toBeNull();
  });

  it("has 1 h1 and headings that step down without a gap", () => {
    expect(headingsInOrder(headingLevels(page))).toBe(true);
  });

  it("shows its sections in the course's order: hero, map, path, rules, setup, then the other pages", () => {
    const sections = [...page.querySelectorAll("main > section")].map((section) => section.id || section.className.split(" ").at(-1));
    expect(sections).toEqual(["hero", "map-band", "path", "rules", "setup", "band-alt"]);
  });
});

describe("the hero", () => {
  const hero = page.querySelector("section.hero");

  it("writes the title as an h1 with no attributes, so a deploy check can look for the exact text", () => {
    expect(html).toContain("<h1>Full stack agentic developer</h1>");
    expect(home.title).toBe("Full stack agentic developer");
  });

  it("puts the brand line, the title and the lede on the panel, from the home file", () => {
    const panel = hero?.querySelector(".hero-panel");
    expect(textOf(panel?.querySelector(".hero-brand"))).toBe(home.brand);
    expect(textOf(panel?.querySelector("h1"))).toBe(home.title);
    expect(textOf(panel?.querySelector(".hero-lede"))).toBe(plain(home.lede));
    expect(panel?.querySelector(".hero-lede strong")?.textContent).toBe("Rookery");
  });

  it("links the first lesson and the path, with the home file's words", () => {
    const links = [...(hero?.querySelectorAll(".hero-cta a") ?? [])];
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [home.ctaStart, "/lessons/setup/"],
      [home.ctaPath, "#path"],
    ]);
    expect(lessons[0]?.id).toBe("setup");
  });

  it("draws the scene behind the text, hidden from a screen reader", () => {
    const scene = hero?.querySelector(":scope > svg");
    expect(scene?.getAttribute("aria-hidden")).toBe("true");
    expect(scene?.querySelector("g.birds")).not.toBeNull();
    expect(scene?.compareDocumentPosition(hero?.querySelector(".hero-panel") as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe("the flight map section", () => {
  const section = page.querySelector("section.map-band");

  it("has the map's title and intro from the home file", () => {
    expect(textOf(section?.querySelector("h2"))).toBe(home.mapTitle);
    expect(texts(section as Element, ":scope > .wrap > p")).toContain(home.mapIntro);
  });

  it("draws the map as a labelled nav with a real link for each of the 65 lessons", () => {
    const map = section?.querySelector("nav.flight-map");
    expect(map?.getAttribute("aria-label")).toBe(home.mapLabel);
    expect(hrefs(map as Element, "a")).toEqual(lessons.map((lesson) => `/lessons/${lesson.id}/`));
    expect(map?.querySelectorAll("section.map-row")).toHaveLength(7);
  });

  it("counts the lessons done under a bar of 65 segments", () => {
    expect(textOf(section?.querySelector(".course-count"))).toBe("0 of 65 lessons done");
    expect(section?.querySelectorAll(".course-bar span")).toHaveLength(65);
  });
});

describe("the path section", () => {
  const section = page.querySelector("section#path");

  it("has the path's title and intro from the home file", () => {
    expect(textOf(section?.querySelector("h2"))).toBe(home.pathTitle);
    expect(texts(section as Element, "p")).toContain(plain(home.pathIntro));
  });

  it("lists the 9 stages in order, each as a card in its stage color", () => {
    const cards = [...(section?.querySelectorAll("ol.stages > li > article.stage-card") ?? [])];
    expect(cards.map((card) => textOf(card.querySelector("h3")))).toEqual(course.stages.map((stage) => stage.title));
    expect(cards.map((card) => card.className)).toEqual(course.stages.map((stage) => `stage-card stage-${stage.id}`));
  });

  it("shows each stage's label as the course wrote it", () => {
    expect(texts(section as Element, ".stage-label")).toEqual([
      "Required",
      "Required",
      "Choose one",
      "Required for front-end and platform work",
      "Required",
      "Required",
      "Choose at least one relay",
      "Choose at least one relay",
      "Choose at least one relay",
    ]);
  });

  it("links each stage's own page and its first lesson, and counts its lessons done", () => {
    expect(hrefs(section as Element, ".stage-card h3 a")).toEqual(course.stages.map((stage) => `/stages/${stage.id}/`));
    expect(hrefs(section as Element, ".stage-card a.stage-start")).toEqual(course.stages.map((stage) => `/lessons/${stage.lessons[0]?.id}/`));
    expect(texts(section as Element, ".stage-count")).toEqual(course.stages.map((stage) => `0 of ${stage.lessons.length} done`));
  });
});

describe("the rules section", () => {
  const section = page.querySelector("section#rules");

  it("has the rules page's title, its 1 paragraph and its 5 rules", () => {
    expect(textOf(section?.querySelector("h2"))).toBe("Five rules of the settlement");
    expect(section?.querySelectorAll("p")).toHaveLength(1);
    expect(section?.querySelectorAll("ol > li")).toHaveLength(5);
    expect(textOf(section?.querySelector("ol > li strong"))).toBe("Agents propose. People sign.");
  });
});

describe("the setup section", () => {
  const section = page.querySelector("section#setup");

  it("has no heading of its own, and the setup page's 3 headings", () => {
    expect(texts(section as Element, "h2")).toEqual(["Before you start", "How each lesson works", "The system you will build"]);
    expect(section?.getAttribute("aria-labelledby")).toBeNull();
  });

  it("sets each heading with what's under it in its own part, so the first 2 can sit side by side", () => {
    const parts = [...(section?.querySelectorAll(".setup-parts > .setup-part") ?? [])];
    expect(parts).toHaveLength(3);
    expect(parts.map((part) => part.firstElementChild?.tagName)).toEqual(["H2", "H2", "H2"]);
    expect(parts[0]?.querySelectorAll("ul > li")).toHaveLength(6);
    expect(parts[1]?.querySelectorAll("ol > li")).toHaveLength(5);
    expect(parts[2]?.querySelector("figure.diagram pre")).not.toBeNull();
    expect(parts[2]?.querySelector(".note")).not.toBeNull();
  });
});

describe("the links to the other pages", () => {
  it("links the 6 other pages, the 4 course pages by their own titles", () => {
    const links = [...page.querySelectorAll("main > section:last-child ul.page-links a")];
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [course.pages["exam-maps"].title, "/exam-maps/"],
      [course.finder.title, "/find/"],
      [course.pages.tested.title, "/tested/"],
      [course.pages.about.title, "/about/"],
      ["How it works", "/how-it-works/"],
      ["Progress", "/progress/"],
    ]);
  });
});
