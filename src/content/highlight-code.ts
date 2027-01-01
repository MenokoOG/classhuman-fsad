import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import ini from "highlight.js/lib/languages/ini";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import python from "highlight.js/lib/languages/python";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { grammarFor } from "./language-map.ts";
import type { CommandLang, FileLang } from "./types.ts";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("css", css);
hljs.registerLanguage("dockerfile", dockerfile);
hljs.registerLanguage("ini", ini);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("markdown", markdown);
hljs.registerLanguage("python", python);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("yaml", yaml);

/** The whole result must be text, `<span class="...">` and `</span>`. Nothing else. */
const ONLY_CLASSED_SPANS = /^(?:[^<]|<span class="[a-z0-9_ -]+">|<\/span>)*$/;

/** An allowed tag, or a lone `<` where no allowed tag starts. */
const TAG_OR_STRAY = /<span class="[a-z0-9_ -]+">|<\/span>|</g;

/** Escapes the same 5 characters highlight.js escapes, the way it writes them. `&` goes first. */
function escapeHtml(code: string): string {
  return code
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/**
 * The tag guard. Throws unless the only tags in `html` are `span` with a class and its close.
 * The caller adds which file or command the code came from.
 */
export function assertOnlyClassedSpans(html: string): void {
  if (ONLY_CLASSED_SPANS.test(html)) return;
  let offset = -1;
  for (const match of html.matchAll(TAG_OR_STRAY)) {
    if (match[0] === "<") {
      offset = match.index;
      break;
    }
  }
  throw new Error(`Highlighted code failed the tag guard at offset ${offset}: ${html.slice(offset, offset + 40)}`);
}

/**
 * Code in, safe HTML out. The grammar comes from `lang` alone, never from a guess.
 * A `lang` with no grammar (bicep, text) comes back escaped and unhighlighted.
 */
export function highlightCode(code: string, lang: FileLang | CommandLang): string {
  const language = grammarFor(lang);
  const html = language === null ? escapeHtml(code) : hljs.highlight(code, { language, ignoreIllegals: true }).value;
  assertOnlyClassedSpans(html);
  return html;
}
