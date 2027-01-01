import { describe, expect, it } from "vitest";
import { parseStage } from "@/content/parse-stage";
import { readSourceFile } from "@/content/source-file";
import { contentError } from "../../fixtures/content/helpers";

const FILE = "content/stages/04-raise-the-second-nest/stage.md";
const HEADER = [
  "kind: stage", "id: raise-the-second-nest", "order: 4", "title: Raise the second nest", "subject: TypeScript",
  "label: Required", "repo: rookery-ts", "startText: Start at TS setup",
];
const BODY = ["", "## Blurb", "", "The same station, built **again**.", "", "## After this you can", "", "Run a job that survives a restart.", "", "## Show your lead", "", "The `build` branch."];

const written = (header: readonly string[] = HEADER, body: readonly string[] = BODY): string => ["---", ...header, "---", ...body, ""].join("\n");
const parse = (text: string) => parseStage(readSourceFile(FILE, text));
const without = (key: string): string[] => HEADER.filter((line) => !line.startsWith(`${key}: `));
const withValue = (key: string, value: string): string[] => HEADER.map((line) => (line.startsWith(`${key}: `) ? `${key}: ${value}` : line));

describe("parseStage", () => {
  it("reads stage.md to the exact typed value, with no lessons yet", () => {
    expect(parse(written())).toEqual({
      file: FILE,
      id: "raise-the-second-nest",
      order: 4,
      title: "Raise the second nest",
      subject: "TypeScript",
      label: "Required",
      repo: "rookery-ts",
      startText: "Start at TS setup",
      blurb: [{ kind: "text", text: "The same station, built " }, { kind: "strong", children: [{ kind: "text", text: "again" }] }, { kind: "text", text: "." }],
      afterThis: [{ kind: "text", text: "Run a job that survives a restart." }],
      showYourLead: [{ kind: "text", text: "The " }, { kind: "code", text: "build" }, { kind: "text", text: " branch." }],
    });
  });

  it("reads the other repo", () => {
    expect(parse(written(withValue("repo", "rookery"))).repo).toBe("rookery");
  });

  it.each(HEADER.map((line) => line.slice(0, line.indexOf(":"))))("rejects a header with no %s", (key) => {
    expect(contentError(() => parse(written(without(key))))).toMatchObject({ file: FILE, line: 0, field: key });
  });

  it.each([
    ["kind", "module", 2],
    ["id", "Raise the nest", 3],
    ["order", "four", 4],
    ["order", "0", 4],
    ["repo", "rookery-js", 8],
  ])("rejects %s: %s", (key, value, line) => {
    expect(contentError(() => parse(written(withValue(key, value))))).toMatchObject({ file: FILE, line, field: key });
  });

  it("rejects an unknown key", () => {
    expect(contentError(() => parse(written([...HEADER, "subtitle: No"])))).toMatchObject({ line: 10, field: "subtitle" });
  });

  it.each([
    [["", "## Blurb", "", "One.", "", "## After this you can", "", "Two."], 0, "Show your lead", "a missing section"],
    [["", "## Blurb", "", "One.", "", "## Show your lead", "", "Three.", "", "## After this you can", "", "Two."], 20, "After this you can", "sections out of order"],
    [["", "## Blurb", "", "One.", "", "## Blurb", "", "Again."], 16, "Blurb", "a section written twice"],
    [["", "## Blurb", "", "One.", "", "## Extra", "", "No."], 16, "section", "an unknown section"],
    [["", "Loose text.", "", ...BODY], 12, "section", "text before the first section"],
    [["", "## Blurb", "", "One.", "", "Two.", ...BODY.slice(4)], 16, "paragraph", "2 paragraphs in a section, named on the second one"],
    [["", "## Blurb", "", "## After this you can", "", "Two.", "", "## Show your lead", "", "Three."], 12, "paragraph", "an empty section, named on its marker"],
    [["", "## Blurb", "", "One.", "", "## After this you can", "", "Two.", "", "## Show your lead"], 20, "paragraph", "an empty last section, named on a line the file has"],
    [["", "## Blurb", "", "- One.", ...BODY.slice(4)], 14, "list", "a list in a section"],
    [["", "## Blurb", "", "A lone * star.", ...BODY.slice(4)], 14, "paragraph", "bad inline text"],
  ])("rejects the body %j at line %i, field %s (%s)", (body, line, field) => {
    expect(contentError(() => parse(written(HEADER, body)))).toMatchObject({ file: FILE, line, field });
  });
});
