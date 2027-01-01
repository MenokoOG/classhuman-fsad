// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DataTable } from "@/components/content/data-table";
import { blockOf, dom, everyBlockLesson, markup, texts } from "./support/render-content";

const lesson = everyBlockLesson();
const block = blockOf(lesson.teach, "table");
const table = (): HTMLElement => dom(<DataTable block={block} lessonId={lesson.id} />);

describe("DataTable", () => {
  it("is a plain table with a head and a body", () => {
    const host = table();
    expect(host.querySelector("table")?.className).toBe("data-table");
    expect(host.querySelectorAll("thead tr")).toHaveLength(1);
    expect(host.querySelectorAll("tbody tr")).toHaveLength(2);
  });

  it("writes an empty header cell as a td, and the others as column headers", () => {
    const cells = [...table().querySelectorAll("thead tr > *")];
    expect(cells.map((cell) => cell.tagName)).toEqual(["TD", "TH", "TH"]);
    expect(cells.map((cell) => cell.getAttribute("scope"))).toEqual([null, "col", "col"]);
    expect(cells.map((cell) => cell.textContent)).toEqual(["", "Vertex", "Bedrock"]);
    expect(table().querySelectorAll("th:empty")).toHaveLength(0);
  });

  it("labels each body cell with its column's header text, and gives no label under an empty header", () => {
    const cells = [...table().querySelectorAll("tbody tr:not(.group) td")];
    expect(cells.map((cell) => cell.getAttribute("data-label"))).toEqual([null, "Vertex", "Bedrock"]);
    // The parser keeps code as written, so a pipe escaped inside code keeps its backslash.
    expect(cells.map((cell) => cell.textContent)).toEqual(["a \\| b", "one | two", ""]);
    expect(cells[0]?.querySelector("code")?.textContent).toBe("a \\| b");
  });

  it("writes a group row as 1 header cell across every column", () => {
    const group = table().querySelector("tbody tr.group");
    expect(group?.children).toHaveLength(1);
    expect(group?.querySelector("th")?.getAttribute("colspan")).toBe("3");
    expect(group?.querySelector("th")?.getAttribute("scope")).toBe("colgroup");
    expect(group?.textContent).toBe("Group row text");
  });

  it("takes the label from the header's text when the header holds code or a link", () => {
    const host = dom(
      <DataTable
        block={{
          kind: "table",
          line: 1,
          head: [[{ kind: "text", text: "Run " }, { kind: "code", text: "pytest" }], [{ kind: "strong", children: [{ kind: "text", text: "Bold" }] }]],
          rows: [{ kind: "row", cells: [[{ kind: "text", text: "a" }], [{ kind: "link", target: { kind: "lesson", lessonId: "m1" }, children: [{ kind: "text", text: "1" }] }]] }],
        }}
      />,
    );
    expect([...host.querySelectorAll("tbody td")].map((cell) => cell.getAttribute("data-label"))).toEqual(["Run pytest", "Bold"]);
    expect(texts(host, "tbody td a")).toEqual(["1"]);
  });

  it("sets no width, align or style attribute", () => {
    expect(markup(<DataTable block={block} />)).not.toMatch(/\s(?:width|align|style)=/);
  });
});
