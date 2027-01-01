import type { InlineText as InlineTree, TableBlock } from "@/content/types";
import { InlineText } from "./inline-text";

interface DataTableProps {
  readonly block: TableBlock;
  readonly lessonId?: string;
}

/** A header cell's words with no markup, for the label a body cell shows when the table is stacked. */
const plainText = (text: InlineTree): string => text.map((node) => ("text" in node ? node.text : node.children.map((child) => child.text).join(""))).join("");

/**
 * A table. Each body cell carries its column's header text as `data-label`,
 * and the style sheet shows it when rows stack on a narrow screen. An empty
 * header cell is a `td`, and the cells under it get no label.
 */
export function DataTable({ block, lessonId }: DataTableProps) {
  const labels = block.head.map(plainText);
  return (
    <table className="data-table">
      <thead>
        <tr>
          {block.head.map((cell, column) =>
            cell.length === 0 ? (
              <td key={column} />
            ) : (
              <th key={column} scope="col">
                <InlineText text={cell} lessonId={lessonId} />
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {block.rows.map((row, at) =>
          row.kind === "group" ? (
            <tr key={at} className="group">
              <th colSpan={block.head.length} scope="colgroup">
                <InlineText text={row.text} lessonId={lessonId} />
              </th>
            </tr>
          ) : (
            <tr key={at}>
              {row.cells.map((cell, column) => (
                <td key={column} data-label={labels[column] || undefined}>
                  <InlineText text={cell} lessonId={lessonId} />
                </td>
              ))}
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}
