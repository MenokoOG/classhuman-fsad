import { describe, expect, it } from "vitest";
import { parsePage } from "@/content/parse-page";
import { readSourceFile } from "@/content/source-file";
import { contentError } from "../../fixtures/content/helpers";

const HOME = [
  "kind: page", "id: home", "title: Build the rookery", "brand: classHuman AI FSAD", "lede: A course you **type**.", "ctaStart: Start at setup",
  "ctaPath: See the path", "mapTitle: Flight map", "mapIntro: 65 stops.", "mapLabel: Flight map of 65 lessons", "pathTitle: The path", "pathIntro: 9 stages, in `order`.",
];
const BODY = ["", "An opening paragraph.", "", "### AWS: AIP-C01 {#exam-aws}", "", "1. One.", "2. Two."];

const written = (header: readonly string[], body: readonly string[] = []): string => ["---", ...header, "---", ...body, ""].join("\n");
const parse = (id: string, text: string) => parsePage(readSourceFile(`content/pages/${id}.md`, text));
const page = (id: string, extra: readonly string[] = [`title: The ${id} page`]): string[] => ["kind: page", `id: ${id}`, ...extra];

describe("parsePage", () => {
  it("reads home.md to the exact typed value", () => {
    expect(parse("home", written(HOME))).toEqual({
      id: "home",
      page: {
        file: "content/pages/home.md",
        title: "Build the rookery",
        brand: "classHuman AI FSAD",
        lede: [{ kind: "text", text: "A course you " }, { kind: "strong", children: [{ kind: "text", text: "type" }] }, { kind: "text", text: "." }],
        ctaStart: "Start at setup",
        ctaPath: "See the path",
        mapTitle: "Flight map",
        mapIntro: "65 stops.",
        mapLabel: "Flight map of 65 lessons",
        pathTitle: "The path",
        pathIntro: [{ kind: "text", text: "9 stages, in " }, { kind: "code", text: "order" }, { kind: "text", text: "." }],
      },
    });
  });

  it("takes blank lines for an empty home body, and rejects any text there", () => {
    expect(parse("home", written(HOME, ["", ""])).id).toBe("home");
    expect(contentError(() => parse("home", written(HOME, ["", "A paragraph."])))).toMatchObject({ file: "content/pages/home.md", line: 16, field: "body" });
  });

  it.each(HOME.map((line) => line.slice(0, line.indexOf(":"))))("rejects a home header with no %s", (key) => {
    expect(contentError(() => parse("home", written(HOME.filter((line) => !line.startsWith(`${key}: `)))))).toMatchObject({ line: 0, field: key });
  });

  it("rejects bad inline text in a home key, on the key's line", () => {
    const header = HOME.map((line) => (line.startsWith("pathIntro: ") ? "pathIntro: A lone [ bracket." : line));
    expect(contentError(() => parse("home", written(header)))).toMatchObject({ line: 13, field: "pathIntro" });
  });

  it("reads a content page to the exact typed value, with a heading anchor", () => {
    expect(parse("exam-maps", written(page("exam-maps", ["title: Exam maps"]), BODY))).toEqual({
      id: "exam-maps",
      page: {
        file: "content/pages/exam-maps.md",
        id: "exam-maps",
        title: "Exam maps",
        blocks: [
          { kind: "paragraph", text: [{ kind: "text", text: "An opening paragraph." }], line: 7 },
          { kind: "heading", text: "AWS: AIP-C01", anchor: "exam-aws", line: 9 },
          { kind: "list", ordered: true, items: [[{ kind: "text", text: "One." }], [{ kind: "text", text: "Two." }]], line: 11 },
        ],
      },
    });
  });

  it.each(["laws", "tested", "about"] as const)("reads %s.md", (id) => {
    expect(parse(id, written(page(id), BODY))).toMatchObject({ id, page: { id, title: `The ${id} page`, blocks: [{ kind: "paragraph" }, { kind: "heading" }, { kind: "list" }] } });
  });

  it("reads setup.md with a null title, and rejects a title there", () => {
    expect(parse("setup", written(page("setup", []), BODY))).toMatchObject({ id: "setup", page: { id: "setup", title: null, file: "content/pages/setup.md" } });
    expect(contentError(() => parse("setup", written(page("setup"), BODY)))).toMatchObject({ line: 4, field: "title" });
  });

  it("reads finder.md through parseFinder", () => {
    const body = ["", "Pick a line.", "", ":::finder", "Situation: A", "Hit: w1 | T | B", ":::"];
    expect(parse("finder", written(page("finder", ["title: Find a topic"]), body))).toEqual({
      id: "finder",
      page: {
        file: "content/pages/finder.md",
        title: "Find a topic",
        intro: [{ kind: "text", text: "Pick a line." }],
        situations: [{ text: "A", hits: [{ lessonId: "w1", title: "T", blurb: "B" }] }],
      },
    });
  });

  it("rejects a missing kind, id or title", () => {
    expect(contentError(() => parse("laws", written(["id: laws", "title: T"], BODY)))).toMatchObject({ line: 0, field: "kind" });
    expect(contentError(() => parse("laws", written(["kind: page", "title: T"], BODY)))).toMatchObject({ line: 0, field: "id" });
    expect(contentError(() => parse("laws", written(page("laws", []), BODY)))).toMatchObject({ line: 0, field: "title" });
  });

  it("rejects another kind, an unknown id, an unknown key and an id that isn't the file name", () => {
    expect(contentError(() => parse("laws", written(["kind: lesson", "id: laws", "title: T"], BODY)))).toMatchObject({ line: 2, field: "kind" });
    expect(contentError(() => parse("rules", written(page("rules"), BODY)))).toMatchObject({ line: 3, field: "id" });
    expect(contentError(() => parse("laws", written(page("laws", ["title: T", "brand: No"]), BODY)))).toMatchObject({ line: 5, field: "brand" });
    expect(contentError(() => parse("about", written(page("laws"), BODY)))).toMatchObject({ file: "content/pages/about.md", line: 3, field: "id" });
    expect(contentError(() => parse("about", written(page("home", HOME.slice(2)))))).toMatchObject({ line: 3, field: "id" });
  });

  it.each([
    [["", ":::weights", "A | 10 | 10%", ":::"], 7, "weights", "a block a page can't hold"],
    [["", ":::finder", "Situation: A", "Hit: w1 | T | B", ":::"], 7, "finder", "a finder block outside finder.md"],
    [["", "## Teach", "", "Text."], 7, "section", "a section marker"],
    [["", "One line.", "A second line."], 8, "paragraph", "a 2-line paragraph"],
  ])("rejects the page body %j at line %i, field %s (%s)", (body, line, field) => {
    expect(contentError(() => parse("tested", written(page("tested"), body)))).toMatchObject({ file: "content/pages/tested.md", line, field });
  });
});
