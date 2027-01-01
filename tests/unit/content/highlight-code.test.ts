import { describe, expect, it } from "vitest";
import { assertOnlyClassedSpans, highlightCode } from "@/content/highlight-code";
import { grammarFor } from "@/content/language-map";
import type { CommandLang, FileLang } from "@/content/types";

const GUARD = /^(?:[^<]|<span class="[a-z0-9_ -]+">|<\/span>)*$/;

/** The text a browser would show: tags dropped, then the 5 entities decoded. */
function textOf(html: string): string {
  return html
    .replace(/<\/?span[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}

/** One sample per `lang` with a grammar, and a class its grammar must write. */
const SAMPLES: readonly (readonly [FileLang, string, string])[] = [
  ["python", "def area(r: float) -> float:\n    return 3.14 * r * r\n", "hljs-keyword"],
  ["typescript", "export const n: number = 1;\n", "hljs-keyword"],
  ["tsx", "export function App(): string {\n  return 'a';\n}\n", "hljs-keyword"],
  ["javascript", "const a = () => 'x';\n", "hljs-keyword"],
  ["json", '{ "name": "rookery", "private": true }\n', "hljs-attr"],
  ["yaml", "name: ci\non:\n  push: true\n", "hljs-attr"],
  ["toml", '[project]\nname = "rookery"\n', "hljs-section"],
  ["css", ".card { color: red; }\n", "hljs-selector-class"],
  ["html", '<!doctype html>\n<div id="root"></div>\n', "hljs-tag"],
  ["markdown", "# Rookery\n\nSome *text*.\n", "hljs-section"],
  ["dockerfile", "FROM python:3.13-slim\nRUN pip install uv\n", "hljs-keyword"],
  ["bash", 'if [ -f a ]; then echo "hi"; fi\n', "hljs-keyword"],
];

describe("highlightCode with a grammar", () => {
  it("has a sample for every lang that has a grammar", () => {
    const all: readonly FileLang[] = [
      "python", "typescript", "tsx", "javascript", "json", "yaml", "toml",
      "css", "html", "markdown", "dockerfile", "bash", "bicep", "text",
    ];
    const withGrammar = all.filter((lang) => grammarFor(lang) !== null);
    expect(SAMPLES.map(([lang]) => lang)).toEqual(withGrammar);
  });

  it.each(SAMPLES)("highlights %s", (lang, code, className) => {
    const html = highlightCode(code, lang);
    expect(html).toContain(`<span class="${className}`);
    expect(html).toMatch(GUARD);
    expect(textOf(html)).toBe(code);
  });

  it.each<CommandLang>(["bash", "python"])("highlights a %s command", (lang) => {
    const html = highlightCode("for x in 1 2; do echo $x; done", lang);
    expect(html).toContain('<span class="hljs-keyword">for</span>');
  });

  it("uses the typescript grammar for tsx and the ini grammar for toml", () => {
    expect(highlightCode("let a: string;", "tsx")).toBe(highlightCode("let a: string;", "typescript"));
    expect(highlightCode('[tool]\nx = "1"', "toml")).toContain('<span class="hljs-section">[tool]</span>');
  });

  it("highlights the script and style parts of an html file", () => {
    const html = highlightCode("<style>a { color: red }</style>\n<script>let a = 1;</script>\n", "html");
    expect(html).toContain('<span class="language-css">');
    expect(html).toContain('<span class="language-javascript">');
    expect(html).toMatch(GUARD);
  });

  it("never guesses: python code in a bash fence is treated as bash", () => {
    const code = "def f():\n    return None\n";
    expect(highlightCode(code, "bash")).not.toBe(highlightCode(code, "python"));
    expect(highlightCode(code, "bash")).not.toContain("hljs-title");
  });

  it("gives an empty string for empty code", () => {
    expect(highlightCode("", "python")).toBe("");
    expect(highlightCode("", "text")).toBe("");
  });
});

describe("highlightCode without a grammar", () => {
  it.each<FileLang>(["bicep", "text"])("returns %s escaped and with no spans", (lang) => {
    const code = "param name string = 'a'\nresource x \"y\" = { a: 1 < 2 && 3 > 2 }\n";
    const html = highlightCode(code, lang);
    expect(html).not.toContain("<");
    expect(html).toBe(
      "param name string = &#x27;a&#x27;\nresource x &quot;y&quot; = { a: 1 &lt; 2 &amp;&amp; 3 &gt; 2 }\n",
    );
    expect(textOf(html)).toBe(code);
  });

  it("escapes & first, so an entity in the code stays as written", () => {
    expect(highlightCode("&lt;b&gt; &amp; &#x27;", "text")).toBe("&amp;lt;b&amp;gt; &amp;amp; &amp;#x27;");
  });
});

describe("highlightCode on hostile code", () => {
  const hostile: readonly string[] = [
    "</script><script>alert(1)</script>",
    '<span onclick="alert(1)">x</span>',
    "<span class=\"hljs-keyword\" onclick='x'>y</span>",
    '<img src=x onerror="alert(1)">',
    "</pre></code><style>*{display:none}</style>",
    "&lt;script&gt; &amp; &#60;b&#62; &quot;",
    "<!-- --><![CDATA[ x ]]><?php echo 1 ?>",
    "x = '</span><span class=\"a\" style=\"x\">'",
    "\u0000<\u2028script\u2029>",
  ];
  const langs: readonly FileLang[] = [
    "python", "typescript", "tsx", "javascript", "json", "yaml", "toml",
    "css", "html", "markdown", "dockerfile", "bash", "bicep", "text",
  ];
  const cases = langs.flatMap((lang) => hostile.map((code) => [lang, code] as const));

  it.each(cases)("%s: %j comes back as text", (lang, code) => {
    const html = highlightCode(code, lang);
    expect(html).toMatch(GUARD);
    expect(html).not.toMatch(/<(?!span class="|\/span>)/);
    expect(html).not.toMatch(/<span class="[^"]*"[^>]/);
    expect(textOf(html)).toBe(code);
  });

  it("escapes a script tag and an ampersand in python", () => {
    const html = highlightCode("a = 1 & 2  # </script><script>", "python");
    expect(html).toContain("&amp;");
    expect(html).toContain("&lt;/script&gt;&lt;script&gt;");
    expect(html).not.toContain("<script");
  });

  it("handles a long file without running out of stack", () => {
    const code = "x = '<b>' & 1\n".repeat(20_000);
    expect(textOf(highlightCode(code, "python"))).toBe(code);
    expect(textOf(highlightCode(code, "text"))).toBe(code);
  });
});

describe("assertOnlyClassedSpans", () => {
  it.each([
    "",
    "plain &lt;b&gt; text",
    '<span class="hljs-keyword">def</span> f',
    '<span class="hljs-title function_">f</span>',
    '<span class="language-css"><span class="hljs-attr">a</span></span>',
  ])("passes %j", (html) => {
    expect(() => assertOnlyClassedSpans(html)).not.toThrow();
  });

  it.each([
    "<script>alert(1)</script>",
    "</script>",
    '<span onclick="x">a</span>',
    '<span class="a" onclick="x">a</span>',
    "<span class='a'>a</span>",
    '<span class="">a</span>',
    '<span class="A">a</span>',
    '<span class="a"b">a</span>',
    '<span  class="a">a</span>',
    '<SPAN class="a">a</SPAN>',
    "<span>a</span>",
    "</span >",
    '<div class="a">a</div>',
    "a < b",
    "<",
    '<span class="a"',
  ])("rejects the forged result %j", (html) => {
    expect(() => assertOnlyClassedSpans(html)).toThrow(/tag guard/);
  });

  it("says where the first bad tag is and shows it", () => {
    expect(() => assertOnlyClassedSpans('ab<span class="k">c</span><b onclick="x">d</b>')).toThrow(
      'Highlighted code failed the tag guard at offset 26: <b onclick="x">d</b>',
    );
  });
});
