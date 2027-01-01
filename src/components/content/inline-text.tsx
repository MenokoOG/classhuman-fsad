import type { ReactNode } from "react";
import type { InlineLeaf, InlineText as InlineTree } from "@/content/types";
import { CourseLink } from "./course-link";

interface InlineTextProps {
  readonly text: InlineTree;
  /** The lesson the text sits in, so a link to one of its own files stays on the page. */
  readonly lessonId?: string;
}

const leaf = (node: InlineLeaf, key: number): ReactNode => (node.kind === "code" ? <code key={key}>{node.text}</code> : node.text);

/**
 * Prose, from its parsed tree: text, code, strong, emphasis and links. Every
 * piece is a React element or a string, so React escapes all of it and no
 * HTML from a content file can reach the page.
 */
export function InlineText({ text, lessonId }: InlineTextProps) {
  return (
    <>
      {text.map((node, index) => {
        switch (node.kind) {
          case "strong":
            return <strong key={index}>{node.children.map(leaf)}</strong>;
          case "em":
            return <em key={index}>{node.children.map(leaf)}</em>;
          case "link":
            return (
              <CourseLink key={index} target={node.target} lessonId={lessonId}>
                {node.children.map(leaf)}
              </CourseLink>
            );
          default:
            return leaf(node, index);
        }
      })}
    </>
  );
}
