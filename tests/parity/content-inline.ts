import type { Inline, InlineLeaf, InlineText, LinkTarget } from "@/content/types";

/** The 5 characters prose writes with a backslash. */
const ESCAPED = /[*`[\]\\]/g;

function leafText(leaf: InlineLeaf): string {
  if (leaf.kind === "text") return leaf.text.replace(ESCAPED, "\\$&");
  const mark = leaf.text.includes("`") ? "``" : "`";
  return `${mark}${leaf.text}${mark}`;
}

/** A link target as content writes it: the bare URL, `lesson:`, `file:` or `page:`. */
export function targetText(target: LinkTarget): string {
  switch (target.kind) {
    case "https":
      return target.url;
    case "lesson":
      return `lesson:${target.lessonId}`;
    case "file":
      return `file:${target.fileId}`;
    case "page":
      return target.anchor === null ? `page:${target.pageId}` : `page:${target.pageId}#${target.anchor}`;
  }
}

function nodeText(node: Inline): string {
  if (node.kind === "text" || node.kind === "code") return leafText(node);
  const inner = node.children.map(leafText).join("");
  if (node.kind === "strong") return `**${inner}**`;
  if (node.kind === "em") return `*${inner}*`;
  return `[${inner}](${targetText(node.target)})`;
}

/** A parsed line of prose, written back in the one form the manifest hashes. */
export function inlineText(text: InlineText): string {
  return text.map(nodeText).join("");
}

/** The link targets in a line of prose, in order. */
export function linkTargets(text: InlineText): string[] {
  return text.flatMap((node) => (node.kind === "link" ? [targetText(node.target)] : []));
}
