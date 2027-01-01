// Read a bash fence the way the rebuild needs it: as command parts made of
// words. This is a reader, never a shell. It runs nothing and expands nothing.

/**
 * One word of a command part.
 *
 * @typedef {object} Word
 * @property {string} text The word with its double quotes removed.
 * @property {string} raw The word as the lesson wrote it.
 * @property {"none" | "all" | "part"} quoted How much of the word sat inside double quotes.
 * @property {boolean} hit True when the word holds a character a shell would act on.
 */

/**
 * A command part, or a quoted span of several lines that is only ever skipped.
 *
 * @typedef {{ kind: "part", text: string, words: Word[] } | { kind: "quoted", text: string, lines: number }} Part
 */

/** Outside double quotes a shell acts on these. Inside, only on the first 2. */
const BARE_HITS = "$`;|<>(";
const QUOTED_HITS = "$`";

/** How many double quotes a line holds, leaving out the ones a backslash escapes. */
function openQuotes(line) {
  let count = 0;
  for (let at = 0; at < line.length; at += 1) {
    if (line[at] === "\\") at += 1;
    else if (line[at] === '"') count += 1;
  }
  return count;
}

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

/** Split one line into words. Double quotes group a word and are removed. A backslash outside quotes counts as a hit. */
function wordsOf(line) {
  const words = [];
  let word = null;
  let inQuote = false;
  const close = () => {
    if (!word) return;
    const { text, raw, hit, sawQuote, bare } = word;
    words.push({ text, raw, hit, quoted: sawQuote ? (bare === 0 ? "all" : "part") : "none" });
    word = null;
  };
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at] ?? "";
    if (!inQuote && /\s/.test(char)) {
      close();
      continue;
    }
    word ??= { text: "", raw: "", hit: false, sawQuote: false, bare: 0 };
    word.raw += char;
    if (char === '"') {
      inQuote = !inQuote;
      word.sawQuote = true;
    } else if (char === "\\" && (!inQuote || '"\\$`'.includes(line[at + 1] ?? ""))) {
      at += 1;
      word.raw += line[at] ?? "";
      word.text += line[at] ?? "";
      word.hit = true;
    } else {
      word.text += char;
      if (!inQuote) word.bare += 1;
      if ((inQuote ? QUOTED_HITS : BARE_HITS).includes(char)) word.hit = true;
    }
  }
  close();
  return words;
}

/** Split a line's words into parts at each bare `&&`. */
function partsOf(line) {
  const parts = [];
  let words = [];
  const close = () => {
    if (words.length > 0) parts.push({ kind: "part", text: words.map((word) => word.raw).join(" "), words });
    words = [];
  };
  for (const word of wordsOf(line)) {
    if (word.text === "&&" && word.quoted === "none") close();
    else words.push(word);
  }
  close();
  return parts;
}

/**
 * The command parts of a bash fence, in order.
 *
 * 1. A line ending in a backslash is joined with the next line.
 * 2. A line with an odd number of double quotes opens a quoted span. That
 *    line and every line through the one that closes the quote are 1 part,
 *    which the caller skips. A Python body after `python -c "` is such a span.
 * 3. Every other line is split into parts on `&&`, and each part into words.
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
    if (openQuotes(line) % 2 === 0) {
      parts.push(...partsOf(line));
      continue;
    }
    let end = at + 1;
    while (end < lines.length && openQuotes(lines[end] ?? "") % 2 === 0) end += 1;
    const last = Math.min(end, lines.length - 1);
    parts.push({ kind: "quoted", text: line.trim(), lines: last - at + 1 });
    at = last;
  }
  return parts;
}
