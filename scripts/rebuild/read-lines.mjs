// Read a bash fence the way the rebuild needs it: as command parts made of
// words. This is a reader, never a shell. It runs nothing and expands nothing.
import { scanLine, wordsOf } from "./read-words.mjs";

/** @typedef {import("./read-words.mjs").Word} Word */

/**
 * A command part, or a span of several lines that is only ever skipped: a
 * quoted text or the body of a here-document.
 *
 * @typedef {{ kind: "part", text: string, words: Word[] } | { kind: "quoted", text: string, lines: number }} Part
 */

/** Join every line that ends in a backslash with the line after it. */
function joinContinued(lines) {
  const joined = [];
  for (let at = 0; at < lines.length; at += 1) {
    let line = lines[at] ?? "";
    while (line.endsWith("\\") && at + 1 < lines.length) {
      at += 1;
      line = `${line.slice(0, -1).trimEnd()} ${(lines[at] ?? "").trimStart()}`;
    }
    joined.push(line);
  }
  return joined;
}

/**
 * Split a line's words into parts at each bare `&&`. A comment holds no
 * word. It stays in the text of the part it follows, so the log shows the
 * line as the lesson wrote it.
 */
function partsOf(line, commentAt) {
  const parts = [];
  let words = [];
  const close = () => {
    if (words.length > 0) parts.push({ kind: "part", text: words.map((word) => word.raw).join(" "), words });
    words = [];
  };
  for (const word of wordsOf(commentAt === -1 ? line : line.slice(0, commentAt))) {
    if (word.text === "&&" && word.quoted === "none") close();
    else words.push(word);
  }
  close();
  if (commentAt === -1) return parts;
  const comment = line.slice(commentAt).trim();
  const last = parts.at(-1);
  if (last) last.text = `${last.text} ${comment}`;
  else parts.push({ kind: "part", text: comment, words: [] });
  return parts;
}

/** The last line of a quoted span that opens on line `at`: the line where the quote closes, or the fence's last line. */
function quoteEnd(lines, at, open) {
  let quote = open;
  let end = at;
  while (quote !== null && end + 1 < lines.length) {
    end += 1;
    quote = scanLine(lines[end] ?? "", quote).open;
  }
  return end;
}

/** The last line of a here-document that opens on line `at`: the line that holds only its end word, or the fence's last line. */
function heredocEnd(lines, at, word) {
  const end = word === null ? -1 : lines.findIndex((line, index) => index > at && line.trim() === word);
  return end === -1 ? lines.length - 1 : end;
}

/**
 * The command parts of a bash fence, in order.
 *
 * 1. A line ending in a backslash is joined with the next line.
 * 2. Everything from a word that starts with `#` is a comment, and holds no command.
 * 3. A line that leaves a quote open, double or single, starts a span. That
 *    line and every line through the one where the quote closes are 1 part,
 *    which the caller skips. A Python body after `python -c "` is such a span.
 * 4. A line with `<<` starts a here-document. That line and every line
 *    through its end word are 1 part, skipped the same way.
 * 5. Every other line is split into parts on `&&`, and each part into words.
 *
 * @param {string} code The fence's text.
 * @returns {Part[]}
 */
export function readParts(code) {
  const lines = joinContinued(code.split("\n"));
  const parts = [];
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at] ?? "";
    if (line.trim() === "") continue;
    const seen = scanLine(line, null);
    if (seen.heredoc === null && seen.open === null) {
      parts.push(...partsOf(line, seen.commentAt));
      continue;
    }
    const last = seen.heredoc === null ? quoteEnd(lines, at, seen.open) : heredocEnd(lines, at, seen.heredoc.word);
    parts.push({ kind: "quoted", text: line.trim(), lines: last - at + 1 });
    at = last;
  }
  return parts;
}
