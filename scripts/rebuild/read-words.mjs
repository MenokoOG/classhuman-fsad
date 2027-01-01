// Split one line of a bash fence into words, and find where a shell would
// stop reading it as commands. A reader, never a shell: nothing is expanded.

/**
 * One word of a command part.
 *
 * @typedef {object} Word
 * @property {string} text The word with its quotes removed.
 * @property {string} raw The word as the lesson wrote it.
 * @property {"none" | "all" | "part"} quoted How much of the word sat inside quotes, double or single.
 * @property {boolean} hit True when the word holds a character a shell would act on.
 */

/** Outside quotes a shell acts on these. Inside double quotes, only on the first 2. Inside single quotes, on none. */
const BARE_HITS = "$`;|<>(";
const QUOTED_HITS = "$`";
const HEREDOC_WORD = /^-?\s*(?:'([^']+)'|"([^"]+)"|\\?([A-Za-z0-9_]+))/;

/**
 * Walk one line the way a shell's reader does, far enough to know 3 things.
 *
 * @param {string} line
 * @param {'"' | "'" | null} open The quote still open from the line before.
 * @returns {{ open: '"' | "'" | null, commentAt: number, heredoc: { word: string | null } | null }}
 *   `open` is the quote still open at the line's end. `commentAt` is where a
 *   comment starts, or -1. `heredoc` is set when the line opens a
 *   here-document, with the word that ends it, or null when that word can't be read.
 */
export function scanLine(line, open) {
  let quote = open;
  let heredoc = null;
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quote === "'") {
      if (char === "'") quote = null;
    } else if (char === "\\") at += 1;
    else if (quote === '"') {
      if (char === '"') quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "#" && (at === 0 || /\s/.test(line[at - 1] ?? ""))) return { open: null, commentAt: at, heredoc };
    else if (heredoc === null && line.startsWith("<<", at) && line[at + 2] !== "<" && line[at - 1] !== "<") {
      const word = HEREDOC_WORD.exec(line.slice(at + 2));
      heredoc = { word: word ? (word[1] ?? word[2] ?? word[3] ?? null) : null };
    }
  }
  return { open: quote, commentAt: -1, heredoc };
}

/**
 * Split one line into words. Quotes group a word and are removed. A
 * backslash outside quotes counts as a hit.
 *
 * @param {string} line A line with no comment and no quote left open.
 * @returns {Word[]}
 */
export function wordsOf(line) {
  const words = [];
  let word = null;
  let quote = null;
  const close = () => {
    if (!word) return;
    const { text, raw, hit, sawQuote, bare } = word;
    words.push({ text, raw, hit, quoted: sawQuote ? (bare === 0 ? "all" : "part") : "none" });
    word = null;
  };
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at] ?? "";
    if (quote === null && /\s/.test(char)) {
      close();
      continue;
    }
    word ??= { text: "", raw: "", hit: false, sawQuote: false, bare: 0 };
    word.raw += char;
    if (quote === "'") {
      if (char === "'") quote = null;
      else word.text += char;
    } else if (char === '"' || (char === "'" && quote === null)) {
      quote = quote === null ? char : null;
      word.sawQuote = true;
    } else if (char === "\\" && (quote === null || '"\\$`'.includes(line[at + 1] ?? ""))) {
      at += 1;
      word.raw += line[at] ?? "";
      word.text += line[at] ?? "";
      word.hit = true;
    } else {
      word.text += char;
      if (quote === null) word.bare += 1;
      if ((quote === null ? BARE_HITS : QUOTED_HITS).includes(char)) word.hit = true;
    }
  }
  close();
  return words;
}
