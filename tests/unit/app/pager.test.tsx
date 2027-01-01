// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Pager } from "@/app/_parts/pager";
import { pageDom, texts } from "./support/render-page";

const previous = { href: "/lessons/setup/", name: "0 Setup in bash" };
const next = { href: "/lessons/m2/", name: "2 Loop and tools" };

describe("Pager", () => {
  it("is a labelled nav with a link back and a link on, each saying which way it goes", () => {
    const page = pageDom(<Pager label="Lessons before and after" what="lesson" previous={previous} next={next} />);
    expect(page.querySelector("nav.pager")?.getAttribute("aria-label")).toBe("Lessons before and after");
    expect([...page.querySelectorAll("nav a")].map((link) => link.getAttribute("href"))).toEqual(["/lessons/setup/", "/lessons/m2/"]);
    expect(texts(page, "nav a")).toEqual(["Previous lesson 0 Setup in bash", "Next lesson 2 Loop and tools"]);
    expect(page.querySelector("a.pager-next")?.getAttribute("href")).toBe("/lessons/m2/");
  });

  it("leaves out the link back at the start, and the link on at the end", () => {
    expect(texts(pageDom(<Pager label="Stages" what="stage" previous={null} next={next} />), "nav a")).toEqual(["Next stage 2 Loop and tools"]);
    expect(texts(pageDom(<Pager label="Stages" what="stage" previous={previous} next={null} />), "nav a")).toEqual(["Previous stage 0 Setup in bash"]);
  });

  it("is nothing at all with nowhere to go", () => {
    expect(pageDom(<Pager label="Stages" what="stage" previous={null} next={null} />).innerHTML).toBe("");
  });
});
