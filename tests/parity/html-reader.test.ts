import { describe, expect, it } from "vitest";
import { parseBlocks } from "@/content/parse-blocks";
import type { Block } from "@/content/types";
import { linesOf } from "../fixtures/content/helpers";
import { blockCode, blockEntry, blockLinks, stepItemEntry } from "./content-blocks";
import type { EntryBlock } from "./content-blocks";
import { blockEntries, codeOf } from "./html-blocks";
import { census } from "./html-census";
import { heroTextFromSource } from "./html-hero";
import { inlineAfterLabel, inlineOf, targetOf } from "./html-inline";
import { linksIn } from "./html-lesson";
import { readScript } from "./html-script";
import { stepOf } from "./html-steps";
import { decodeReferences, tokenize } from "./html-tokens";
import { below, expectKids, kids, parseHtml, shapeOf, textOf } from "./html-tree";
import type { HtmlElement } from "./html-tree";

/** The elements at the top of a piece of markup. */
const elements = (html: string): HtmlElement[] => kids(parseHtml(html).root);
const only = (html: string): HtmlElement => elements(html)[0] as HtmlElement;

const figure = (lang: string, code: string): string =>
  `<figure class="file cmdfig"><figcaption><code>${lang}</code><span>1 line</span><button type="button" class="copy">Copy</button></figcaption><pre><code class="language-${lang}">${code}</code></pre></figure>`;

describe("decodeReferences", () => {
  it("decodes the 6 references the page uses, and counts them", () => {
    const tally = new Map<string, number>();
    expect(decodeReferences("a &lt; b &gt; c &amp; &quot;d&quot; e&#8209;f &#39;", tally)).toBe("a < b > c & \"d\" e\u2011f '");
    expect(Object.fromEntries(tally)).toEqual({ "&lt;": 1, "&gt;": 1, "&amp;": 1, "&quot;": 2, "&#8209;": 1, "&#39;": 1 });
  });

  it("decodes once, so a written &amp;lt; stays the text &lt;", () => {
    expect(decodeReferences("if (a &amp;lt; b) &amp;amp;")).toBe("if (a &lt; b) &amp;");
  });

  it.each(["&nbsp;", "&#160;", "&#xA0;", "&copy", "a & b", "&"])("refuses %s", (text) => {
    expect(() => decodeReferences(text)).toThrow(/isn't one of the 6/);
  });
});

describe("tokenize", () => {
  it("splits tags and text, keeps the case of names, and leaves text as written", () => {
    expect(tokenize('<!DOCTYPE html><p class="a b" hidden>x &amp; y</p><linearGradient id="g"/>')).toEqual([
      { kind: "open", name: "p", attrs: [["class", "a b"], ["hidden", ""]], selfClosing: false, at: 15 },
      { kind: "text", text: "x &amp; y", raw: false, at: 37 },
      { kind: "close", name: "p", at: 46 },
      { kind: "open", name: "linearGradient", attrs: [["id", "g"]], selfClosing: true, at: 50 },
    ]);
  });

  it("reads a > inside an attribute value as part of the value", () => {
    expect(tokenize('<a title="a > b">x</a>')[0]).toMatchObject({ attrs: [["title", "a > b"]] });
  });

  it("takes a script or style body as raw text, tags and all", () => {
    const tokens = tokenize("<script>if (a < b && c) { x = '<p>'; }</script><style>a>b{}</style>");
    expect(tokens.filter((token) => token.kind === "text")).toEqual([
      { kind: "text", text: "if (a < b && c) { x = '<p>'; }", raw: true, at: 8 },
      { kind: "text", text: "a>b{}", raw: true, at: 54 },
    ]);
  });

  it.each([
    ["<!-- note --><p>x</p>", /line 1: a < that starts no tag/],
    ["<p>a < b</p>", /a < that starts no tag/],
    ["<p class='a'>x</p>", /attribute values need double quotes/],
    ["<p class=a>x</p>", /attribute values need double quotes/],
    ["<p>\n<p class=\"a\"", /line 2: <p> doesn't end/],
    ["<p>x</p class=\"a\">", /holds more than a name/],
    ["<script>x", /<script> is never closed/],
  ])("stops on %j", (html, message) => {
    expect(() => tokenize(html)).toThrow(message);
  });
});

describe("parseHtml", () => {
  it("builds a tree with decoded text, void elements and self-closed ones", () => {
    const { root, references } = parseHtml('<div id="a"><input type="checkbox"> x &gt; y<svg><path d="M0"/></svg></div>');
    const div = only('<div id="a"><input type="checkbox"> x &gt; y<svg><path d="M0"/></svg></div>');
    expect(kids(root)).toHaveLength(1);
    expect(expectKids(div, "input", "svg").map(shapeOf)).toEqual(["input", "svg"]);
    expect(div.children[1]).toBe(" x > y");
    expect(textOf(div)).toBe(" x > y");
    expect(below(div).map((element) => element.tag)).toEqual(["input", "svg", "path"]);
    expect(Object.fromEntries(references)).toEqual({ "&gt;": 1 });
  });

  it("decodes attribute values, but not a link tag's or a script's body", () => {
    const [meta, link, script] = elements('<meta content="a &quot;b&quot;"><link href="https://x/?a=1&b=2"><script>a && b</script>');
    expect(meta?.attrs.get("content")).toBe('a "b"');
    expect(link?.attrs.get("href")).toBe("https://x/?a=1&b=2");
    expect(textOf(script as HtmlElement)).toBe("a && b");
  });

  it.each([
    ["<p><b>x</p></b>", /<\/p> doesn't close the open <b>/],
    ["</p>", /<\/p> doesn't close/],
    ["<div><p>x</p>", /<div> is never closed/],
    ['<p class="a" class="b">x</p>', /repeats the attribute class/],
    ["<p>a &nbsp; b</p>", /line 1: character reference "&nbsp;"/],
    ["<p>a\r\n</p>", /holds a CR/],
  ])("stops on %j", (html, message) => {
    expect(() => parseHtml(html)).toThrow(message);
  });

  it("says what an element holds when it isn't what was expected", () => {
    expect(() => expectKids(only('<div class="x"><p>a</p><ul></ul></div>'), "p", "ol")).toThrow("<div.x> holds p, ul; expected p, ol");
    expect(expectKids(only("<div><p>a</p><ul></ul><ol></ol></div>"), "*", "...")).toHaveLength(3);
    expect(() => expectKids(only("<div></div>"), "p", "...")).toThrow("holds nothing");
  });
});

describe("inlineOf", () => {
  const prose = (html: string): string => inlineOf(only(`<p>${html}</p>`).children);

  it("writes prose the way content files do", () => {
    expect(prose('a*b [c] `d` e\\f <code>g*h</code> <b>i <code>j</code></b> <strong>k</strong> <em>l</em> <a href="https://nodejs.org/api/">m</a>')).toBe(
      "a\\*b \\[c\\] \\`d\\` e\\\\f `g*h` **i `j`** **k** *l* [m](https://nodejs.org/api/)",
    );
    expect(prose("<code>a`b</code>")).toBe("``a`b``");
  });

  it.each([
    ["#lesson-m1", "lesson:m1"],
    ["#f-m1-2", "file:f-m1-2"],
    ["#exam-aws", "page:exam-maps#exam-aws"],
    ["#exam", "page:exam-maps"],
    ["#top", "page:home"],
    ["#path", "page:home#path"],
    ["#find", "page:finder"],
    ["#tested", "page:tested"],
    ["#license", "page:about"],
    ["https://nodejs.org/api/sqlite.html", "https://nodejs.org/api/sqlite.html"],
  ])("turns the href %s into %s", (href, target) => {
    expect(targetOf(href)).toBe(target);
  });

  it.each([
    ['<a href="http://nodejs.org/">x</a>', /is none the course knows/],
    ['<a href="#nowhere">x</a>', /is none the course knows/],
    ["<a>x</a>", /has no href attribute/],
    ["<span>x</span>", /<span> isn't an inline element/],
    ["<b><em>x</em></b>", /<b> holds <em>/],
    ["<code><b>x</b></code>", /<code> span holds text/],
    ["<code></code>", /can't be empty/],
  ])("stops on %s", (html, message) => {
    expect(() => prose(html)).toThrow(message);
  });

  it("drops a bold label and the space after it, and says which label it was", () => {
    expect(inlineAfterLabel(only("<p><b>Check.</b> It prints <code>1</code>.</p>"), ["Check."])).toEqual({ label: "Check.", text: "It prints `1`." });
    expect(inlineAfterLabel(only("<p><b>Try first:</b> <code>x</code>?</p>"), ["Self-check:", "Try first:"])).toEqual({ label: "Try first:", text: "`x`?" });
    expect(() => inlineAfterLabel(only("<p><b>Note.</b> x</p>"), ["Check."])).toThrow(/must start with a bold label \(Check\.\) and a space/);
    expect(() => inlineAfterLabel(only("<p><b>Check.</b>x</p>"), ["Check."])).toThrow(/and a space/);
    expect(() => inlineAfterLabel(only("<p>Check. x</p>"), ["Check."])).toThrow(/must start with a bold label/);
  });
});

/** The same made-up column twice: as content text, and as the markup the source page would use for it. */
const CONTENT = `Small: Use \`a*b\` and a \\[bracket\\], with a [link](https://nodejs.org/api/a?b=1&c=2).

### A heading

A paragraph with **bold \`code\`** and *emphasis*, then [a lesson](lesson:m1) and [the map](page:exam-maps#exam-aws).

- one
- two \`x\`

1. first
2. second

> A quote.

:::facts
Build :: A thing.
Not tested :: Another \`thing\`.
:::

:::docs
- [Docs](https://nodejs.org/docs) (course)
- [More](https://nodejs.org/more)
:::

|  | B |
|---|---|
| a | b |
|= **Group** (10%) |

:::note warn title="Careful"
This costs money.
:::

:::note pause title="Good place to stop"
Commit now.

\`\`\`cmd lang="bash"
git commit -m "x && y <z>"
\`\`\`
:::

:::weights
1. Vision | 42 | 10 to 15%
:::

Self-check: Why?
Answer: Because \`so\`.

\`\`\`cmd lang="python"
print("a < b & c")
if a &lt; b: pass
\`\`\`

\`\`\`layout title="Files in this lesson"
src/
  a.ts
\`\`\`

\`\`\`flow
a -> b

\`\`\``;

const MARKUP = [
  '<p class="small">Use <code>a*b</code> and a [bracket], with a <a href="https://nodejs.org/api/a?b=1&amp;c=2">link</a>.</p>',
  "<h3>A heading</h3>",
  '<p>A paragraph with <b>bold <code>code</code></b> and <em>emphasis</em>, then <a href="#lesson-m1">a lesson</a> and <a href="#exam-aws">the map</a>.</p>',
  "<ul><li>one</li><li>two <code>x</code></li></ul>",
  "<ol>\n <li>first</li>\n <li>second</li>\n</ol>",
  "<blockquote>A quote.</blockquote>",
  '<dl class="facts"><div><dt>Build</dt><dd>A thing.</dd></div><div><dt>Not tested</dt><dd>Another <code>thing</code>.</dd></div></dl>',
  '<ul class="docs"><li><a href="https://nodejs.org/docs">Docs</a> (course)</li><li><a href="https://nodejs.org/more">More</a></li></ul>',
  '<div class="tablewrap"><table class="stack"><thead><tr><th></th><th>B</th></tr></thead><tbody><tr><td>a</td><td>b</td></tr><tr class="dom"><td colspan="2"><b>Group</b> (10%)</td></tr></tbody></table></div>',
  '<div class="note warn"><b>Careful</b><p>This costs money.</p></div>',
  `<div class="note pause"><b>Good place to stop</b><p>Commit now.</p>${figure("bash", 'git commit -m "x &amp;&amp; y &lt;z&gt;"')}</div>`,
  '<div class="weights"><div><b>1. Vision</b><i style="width:42%"></i><span>10 to 15%</span></div></div>',
  '<details class="quiz"><summary><b>Self-check:</b> Why?</summary><p>Because <code>so</code>.</p></details>',
  figure("python", 'print("a &lt; b &amp; c")\nif a &amp;lt; b: pass'),
  '<p class="small cap">Files in this lesson</p><pre class="cmd layout"><code>src/\n  a.ts</code></pre>',
  '<pre class="cmd flow"><code>a -&gt; b\n</code></pre>',
].join("");

const STEPS = `:::steps
Step: Do it

Create the file.

File: f-x1-1

Sub: On Linux

\`\`\`cmd lang="bash"
ls
\`\`\`

Try first: What prints?
Answer: Names.

:::note warn title="This step spends money"
It calls the API.
:::

Check: It prints \`a\`, or see [this](lesson:m2).

After the check.

Fix: Run it again.

Break: Break it on purpose

Check: It fails.

Fix: Put it back.
:::

:::criteria
- One \`thing\` holds.
- Another does.
:::`;

const done = (id: string): string => `<label class="step-done"><input type="checkbox" id="${id}"> <span>Done, and the check matched</span></label>`;
const STEPS_MARKUP = [
  '<ol class="do"><li><b class="st">Do it</b><p>Create the file.</p><p class="refnote">Reference file: <a href="#f-x1-1"><code>a.py</code></a></p>',
  `<p class="sublab"><b>On Linux</b></p>${figure("bash", "ls")}`,
  '<details class="quiz"><summary><b>Try first:</b> What prints?</summary><p>Names.</p></details>',
  '<div class="note warn"><b>This step spends money</b><p>It calls the API.</p></div>',
  '<div class="chk-line"><p><b>Check.</b> It prints <code>a</code>, or see <a href="#lesson-m2">this</a>.</p></div><p>After the check.</p>',
  `<details class="fix"><summary>If it fails</summary><p>Run it again.</p></details>${done("c-x1-s1")}</li>`,
  '<li><b class="st">Break it on purpose</b><div class="chk-line"><p><b>Check.</b> It fails.</p></div>',
  `<details class="fix"><summary>If it fails</summary><p>Put it back.</p></details>${done("c-x1-s2")}</li></ol>`,
  '<div class="crit"><label><input type="checkbox" id="c-x1-1"> <span>One <code>thing</code> holds.</span></label><label><input type="checkbox" id="c-x1-2"> <span>Another does.</span></label></div>',
].join("");

const parse = (text: string, section: "teach" | "steps"): Block[] => {
  const lines = linesOf(`${text}\n`);
  return parseBlocks("content/test.md", lines, 1, lines.length, { section, lessonId: "x1" });
};

describe("the 2 readers on the same made-up column", () => {
  it("give the same entry for every kind of block", () => {
    const blocks = parse(CONTENT, "teach");
    const fromContent = blocks.map((block) => blockEntry(block as EntryBlock));
    expect(blockEntries(elements(MARKUP))).toEqual(fromContent);
    expect(fromContent.map((each) => each.slice(0, each.indexOf(":")))).toEqual([
      "small", "heading", "paragraph", "list", "list", "quote", "facts", "docs", "table", "note", "note", "weights", "reveal", "command", "diagram", "diagram",
    ]);
  });

  it("give the same links and the same code, in the same order", () => {
    const blocks = parse(CONTENT, "teach");
    const holder = only(`<div>${MARKUP}</div>`);
    expect(linksIn(holder)).toEqual(blockLinks(blocks));
    expect(linksIn(holder)).toEqual(["https://nodejs.org/api/a?b=1&c=2", "lesson:m1", "page:exam-maps#exam-aws", "https://nodejs.org/docs", "https://nodejs.org/more"]);
    const code = below(holder).filter((element) => element.tag === "pre").map(codeOf);
    expect(code).toEqual(blockCode(blocks));
    expect(code).toEqual(['git commit -m "x && y <z>"', 'print("a < b & c")\nif a &lt; b: pass', "src/\n  a.ts", "a -> b\n"]);
  });

  it("give the same steps and criteria", () => {
    const [steps, criteria] = parse(STEPS, "steps");
    const [list, boxes] = elements(STEPS_MARKUP);
    if (steps?.kind !== "steps" || criteria?.kind !== "criteria" || !list || !boxes) throw new Error("the fixture didn't parse to steps and criteria");
    const fromHtml = kids(list).map((item, index) => stepOf(item, `x1-s${index + 1}`));

    expect(fromHtml.map((step) => [step.id, step.title, step.breakIt])).toEqual(steps.steps.map((step) => [step.id, step.title, step.breakIt]));
    expect(fromHtml.map((step) => step.items)).toEqual(steps.steps.map((step) => step.items.map(stepItemEntry)));
    expect(fromHtml[0]?.items.map((each) => each.slice(0, each.indexOf(":")))).toEqual(["paragraph", "file-ref", "sub-label", "command", "reveal", "note", "check", "paragraph"]);
    expect(fromHtml[0]?.items[1]).toBe("file-ref:f-x1-1");
    expect(linksIn(only(`<div>${STEPS_MARKUP}</div>`))).toEqual(blockLinks([steps, criteria]));
  });
});

describe("the block reader's refusals", () => {
  it.each([
    ["<section>x</section>", /<section> isn't a block this reader knows/],
    ['<p class="lead">x</p>', /<p\.lead> isn't a block/],
    ['<p class="small cap">Files</p><p>x</p>', /must sit right before a layout or flow diagram/],
    ['<pre class="cmd layout"><code>x</code></pre>', /<pre\.cmd\.layout> isn't a block/],
    ['<pre class="cmd flow"><code><b>x</b></code></pre>', /holds text only/],
    ['<div class="weights"><div><b>a</b><i style="width:4em"></i><span>b</span></div></div>', /width:N%/],
    ['<div class="note"><p>x</p></div>', /a note holds a bold title/],
    ['<ul class="docs"><li>See <a href="https://nodejs.org/">x</a></li></ul>', /a docs item is 1 link/],
    ['<details class="quiz"><summary><b>Quiz:</b> x</summary><p>y</p></details>', /must start with a bold label \(Self-check: or Try first:\)/],
    ["<p>a\nb</p>", /a hashed part holds a newline/],
  ])("stops on %s", (html, message) => {
    expect(() => blockEntries(elements(html))).toThrow(message);
  });

  it.each([
    ["<li><p>x</p></li>", /doesn't start with its title/],
    ['<li><b class="st">T</b><ul><li>x</li></ul></li>', /holds <ul>, which isn't a step item/],
    ['<li><b class="st">T</b><p>x</p></li>', /has no "If it fails"/],
    ['<li><b class="st">T</b><details class="fix"><summary>Help</summary><p>x</p></details></li>', /needs exactly 1 "If it fails"/],
  ])("stops on the step %s", (html, message) => {
    expect(() => stepOf(only(html), "x1-s1")).toThrow(message);
  });
});

describe("census", () => {
  it("counts the course's parts over the whole body, and leaves out the links components draw", () => {
    const body = only(
      [
        '<body><nav><a href="#lesson-m1">1 Model</a></nav><p class="cta"><a href="#path">See the path</a></p><a class="go" href="#lesson-m1">Start</a>',
        `<div>${MARKUP}</div><div>${STEPS_MARKUP}</div>`,
        '<figure class="file" id="f-x1-1"><figcaption><code>a.py</code><span>1 line</span><button type="button" class="copy">Copy</button></figcaption><pre><code class="language-python">x = 1</code></pre></figure></body>',
      ].join(""),
    );
    const [nav, cta] = kids(body);

    expect(census(body, [nav as HtmlElement, cta as HtmlElement], 1, 1)).toEqual({
      stages: 1, lessons: 1, steps: 2, breakSteps: 1, criteria: 2, reveals: 2, files: 1, notTested: 1, commands: 3, httpsLinks: 3, courseLinks: 3, fileRefs: 1,
    });
  });
});

describe("readScript", () => {
  const script = [
    "const KEY = 1;",
    'const ST = [{"k":"m1","d":"1","s":"Model","c":"#0a5cff","g":0}];',
    'const GROUPS = ["Row one"];',
    'const names = {"m1": "Model and runtime"};',
    'const finder = [["It hangs", [["Budgets", "m1", "Cap the calls."]]]];',
  ].join("\n");

  it("reads the 4 constants", () => {
    const data = readScript(script);
    expect(data.lessons).toEqual([{ key: "m1", short: "Model", row: 0 }]);
    expect(data.rows).toEqual(["Row one"]);
    expect(data.names.get("m1")).toBe("Model and runtime");
    expect(data.finder).toEqual([{ text: "It hangs", hits: [{ title: "Budgets", lessonId: "m1", blurb: "Cap the calls." }] }]);
  });

  it.each([
    ["const ST = [", "const ST = {", /the script's ST isn't a JSON literal/],
    ['[{"k":"m1","d":"1","s":"Model","c":"#0a5cff","g":0}]', '{"k":"m1"}', /ST doesn't have the shape/],
    ['"k":"m1"', '"k":1', /ST doesn't have the shape/],
    ['["Row one"]', "[1]", /GROUPS doesn't have the shape/],
    ['{"m1": "Model and runtime"}', '{"m1": 2}', /names doesn't have the shape/],
    ['"Cap the calls."]', '"Cap the calls.", "more"]', /finder doesn't have the shape/],
    ['[["Budgets", "m1", "Cap the calls."]]', "[]", /finder doesn't have the shape/],
    ["const GROUPS", "const ROWS", /has 0 lines "const GROUPS = \.\.\.;", expected 1/],
  ])("stops when %s becomes %s", (from, to, message) => {
    expect(() => readScript(script.replace(from, to))).toThrow(message);
  });
});

describe("heroTextFromSource", () => {
  it("writes 1 line per element with sorted attributes, and prefixes ids and what points at them", () => {
    const svg = only('<svg viewBox="0 0 1 1" aria-hidden="true"><defs><linearGradient id="sky" x1="0"/></defs><rect stroke-width="2" fill="url(#sky)"/><use href="#bird" class="b"/></svg>');
    expect(heroTextFromSource(svg)).toBe(
      ['svg aria-hidden="true" viewBox="0 0 1 1"', "defs", 'linearGradient id="hero-sky" x1="0"', 'rect fill="url(#hero-sky)" stroke-width="2"', 'use class="b" href="#hero-bird"'].join("\n"),
    );
  });
});
