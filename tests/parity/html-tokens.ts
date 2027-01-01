/**
 * A small tag tokenizer for the source page, written for the parity test. It
 * reads only the forms the page uses and stops on anything else: attribute
 * values in double quotes, no comments, and exactly 6 character references.
 */

export type HtmlToken =
  | { readonly kind: "open"; readonly name: string; readonly attrs: readonly (readonly [string, string])[]; readonly selfClosing: boolean; readonly at: number }
  | { readonly kind: "close"; readonly name: string; readonly at: number }
  /** `raw` text is a script or style body: it holds no references and is never decoded. */
  | { readonly kind: "text"; readonly text: string; readonly raw: boolean; readonly at: number };

/** A fault in the source page, with the line it's on. */
export class HtmlReadError extends Error {
  constructor(html: string, at: number, detail: string) {
    super(`source page, line ${html.slice(0, at).split("\n").length}: ${detail}`);
    this.name = "HtmlReadError";
  }
}

/** The only character references the source page uses. */
const REFERENCES: Readonly<Record<string, string>> = { "&gt;": ">", "&amp;": "&", "&lt;": "<", "&quot;": '"', "&#8209;": "\u2011", "&#39;": "'" };
const REFERENCE = /&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);?|&/g;
const RAW_TEXT = ["script", "style"];
const NAME = /[A-Za-z][A-Za-z0-9]*/y;
const ATTRIBUTE = /\s+([^\s"'<>/=]+)(?:="([^"]*)")?/y;
const TAG_END = /\s*(\/?)>/y;

/**
 * Decode character references exactly once. So `&amp;lt;` becomes the text
 * `&lt;` and stays that way: 4 code blocks hold one, and a second decode would
 * change their bytes.
 *
 * @param tally counts each reference met, when given.
 * @throws Error on a reference outside the 6, and on a bare `&`.
 */
export function decodeReferences(text: string, tally?: Map<string, number>): string {
  return text.replace(REFERENCE, (reference) => {
    const decoded = REFERENCES[reference];
    if (decoded === undefined) throw new Error(`character reference ${JSON.stringify(reference)} isn't one of the 6 the page uses`);
    tally?.set(reference, (tally.get(reference) ?? 0) + 1);
    return decoded;
  });
}

/**
 * Split the page into start tags, end tags and text. Nothing is decoded here,
 * and names keep the letter case the page wrote them in.
 *
 * @throws HtmlReadError on a comment, a stray `<`, a tag that never ends or an attribute value without double quotes.
 */
export function tokenize(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  const fail = (at: number, detail: string): HtmlReadError => new HtmlReadError(html, at, detail);
  const match = (pattern: RegExp, at: number): RegExpExecArray | null => {
    pattern.lastIndex = at;
    return pattern.exec(html);
  };
  let at = html.startsWith("<!DOCTYPE html>") ? "<!DOCTYPE html>".length : 0;
  while (at < html.length) {
    if (html[at] !== "<") {
      const end = html.indexOf("<", at);
      const stop = end === -1 ? html.length : end;
      tokens.push({ kind: "text", text: html.slice(at, stop), raw: false, at });
      at = stop;
      continue;
    }
    const closing = html[at + 1] === "/";
    const name = match(NAME, at + (closing ? 2 : 1));
    if (!name) throw fail(at, `a < that starts no tag: ${JSON.stringify(html.slice(at, at + 20))}`);
    let next = NAME.lastIndex;
    const attrs: [string, string][] = [];
    for (let attribute = match(ATTRIBUTE, next); attribute; attribute = match(ATTRIBUTE, next)) {
      attrs.push([attribute[1] as string, attribute[2] ?? ""]);
      next = ATTRIBUTE.lastIndex;
    }
    const end = match(TAG_END, next);
    if (!end) throw fail(at, `<${name[0]}> doesn't end where a tag should; attribute values need double quotes`);
    next = TAG_END.lastIndex;
    if (closing) {
      if (attrs.length > 0 || end[1] === "/") throw fail(at, `</${name[0]}> holds more than a name`);
      tokens.push({ kind: "close", name: name[0], at });
    } else {
      tokens.push({ kind: "open", name: name[0], attrs, selfClosing: end[1] === "/", at });
      if (RAW_TEXT.includes(name[0])) {
        const stop = html.indexOf(`</${name[0]}>`, next);
        if (stop === -1) throw fail(at, `<${name[0]}> is never closed`);
        if (stop > next) tokens.push({ kind: "text", text: html.slice(next, stop), raw: true, at: next });
        next = stop;
      }
    }
    at = next;
  }
  return tokens;
}
