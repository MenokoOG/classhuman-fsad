import { highlightCode } from "@/content/highlight-code";
import type { CommandLang, FileLang } from "@/content/types";
import { CopyButton } from "./copy-button";

interface CodeBoxProps {
  /** A reference file's id, `f-K-N`. It is the anchor links point at. */
  readonly id?: string;
  /** What the box is called: a file's path or label, or a command's language. */
  readonly caption: string;
  readonly code: string;
  readonly lang: FileLang | CommandLang;
  /** True for a command inside the lesson text, which is drawn smaller than a reference file. */
  readonly command?: boolean;
}

/** "N lines", counted with 1 final newline left out. */
function lineCount(code: string): string {
  const lines = code.replace(/\n$/, "").split("\n").length;
  return lines === 1 ? "1 line" : `${lines} lines`;
}

/** Highlight at build time. A result that fails the highlighter's own check stops the build, with the code's name in the message. */
function highlighted(code: string, lang: FileLang | CommandLang, name: string): string {
  try {
    return highlightCode(code, lang);
  } catch (cause) {
    throw new Error(`${name}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
  }
}

/** Code with its caption, its line count and a copy button. The `pre` scrolls inside itself, so it takes focus and has a name. */
export function CodeBox({ id, caption, code, lang, command = false }: CodeBoxProps) {
  const html = highlighted(code, lang, id === undefined ? caption : `${id} (${caption})`);
  return (
    <figure id={id} className={command ? "code-box command" : "code-box"}>
      <figcaption>
        <code>{caption}</code>
        <span className="line-count">{lineCount(code)}</span>
        <CopyButton text={code} what={caption} />
      </figcaption>
      <pre tabIndex={0} role="group" aria-label={`${caption}, code`}>
        {/* The one place HTML is set from a string. highlightCode escapes the code and lets through only spans with a class. */}
        {/* eslint-disable-next-line no-restricted-syntax */}
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </figure>
  );
}
