import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface AddCspHashes {
  policyFor(hashes: readonly string[]): string;
  inlineScriptHashes(html: string): string[];
  findInlineStyle(html: string): string | null;
  addPolicy(html: string): string;
  main(root?: string, log?: (line: string) => void): Promise<{ pages: number; scripts: number }>;
}

// Loaded by URL because the project does not type-check JavaScript files.
const scriptUrl = new URL("../../../scripts/add-csp-hashes.mjs", import.meta.url).href;
const csp = (await import(/* @vite-ignore */ scriptUrl)) as AddCspHashes;

const CHARSET = '<meta charSet="utf-8"/>';
const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("base64");
const page = (body: string): string => `<!DOCTYPE html><html><head>${CHARSET}<title>t</title></head><body>${body}</body></html>`;

describe("policyFor", () => {
  it("writes the 11 directives with no hash when the page has no inline script", () => {
    expect(csp.policyFor([])).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; " +
        "manifest-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'",
    );
  });

  it("lists each hash in script-src and nowhere else", () => {
    const policy = csp.policyFor(["aaa=", "bbb="]);
    expect(policy).toContain("script-src 'self' 'sha256-aaa=' 'sha256-bbb=';");
    expect(policy.match(/sha256-/g)).toHaveLength(2);
  });

  it("never allows inline or eval", () => {
    expect(csp.policyFor(["aaa="])).not.toMatch(/unsafe/);
  });
});

describe("inlineScriptHashes", () => {
  it("hashes the exact text of an inline script", () => {
    const code = 'self.__next_f.push([1,"a\\u003cb"])';
    expect(csp.inlineScriptHashes(page(`<script>${code}</script>`))).toEqual([sha(code)]);
  });

  it("hashes an inline script that has attributes, and keeps its line breaks", () => {
    const code = '\n{"a": 1}\n';
    expect(csp.inlineScriptHashes(page(`<script id="data" type="application/json">${code}</script>`))).toEqual([sha(code)]);
  });

  it("skips a script with src", () => {
    expect(csp.inlineScriptHashes(page('<script src="/classhuman-fsad/_next/a.js" async=""></script>'))).toEqual([]);
  });

  it("gives one hash per distinct script, in page order", () => {
    const html = page('<script>one()</script><script src="/x.js"></script><script>two()</script><script>one()</script>');
    expect(csp.inlineScriptHashes(html)).toEqual([sha("one()"), sha("two()")]);
  });

  it.each([
    ["a tag in capitals", "<SCRIPT>a()</SCRIPT>", ["a()"]],
    ["a closing tag with a space before its end", "<script>a()</script >", ["a()"]],
    ["a closing tag in capitals on a new line", "<script>a()</Script\n>", ["a()"]],
    ["a double-quoted attribute value that holds >", '<script data-x="a>b">c()</script>', ["c()"]],
    ["a single-quoted attribute value that holds >", "<script data-x='a>b'>c()</script>", ["c()"]],
    ["an attribute value that holds the text src=", '<script data-x=" src=1">d()</script>', ["d()"]],
    ["an attribute whose name only ends in src", '<script data-src="/x.js">e()</script>', ["e()"]],
  ])("hashes the text the browser would run: %s", (_name, body, codes) => {
    expect(csp.inlineScriptHashes(page(body))).toEqual(codes.map(sha));
  });

  it.each([
    ["src in capitals", '<script SRC="/x.js"></script>'],
    ["src with spaces around the equals sign", '<script src = "/x.js"></script>'],
    ["src after another attribute, on a new line", '<script async=""\nsrc="/x.js"></script>'],
    ["src with no value", "<script src></script>"],
  ])("gives no hash to a script with %s", (_name, body) => {
    expect(csp.inlineScriptHashes(page(body))).toEqual([]);
  });

  it("does not take escaped script tags in visible text for a script", () => {
    expect(csp.inlineScriptHashes(page("<pre><code>&lt;script&gt;alert(1)&lt;/script&gt;</code></pre>"))).toEqual([]);
  });
});

describe("findInlineStyle", () => {
  it("finds nothing in a clean page", () => {
    expect(csp.findInlineStyle(page('<p class="lede">styles are in a file</p><link rel="stylesheet" href="/a.css"/>'))).toBeNull();
  });

  it.each([
    ["a double-quoted style attribute", '<p style="color:red">x</p>'],
    ["a single-quoted style attribute", "<p style='color:red'>x</p>"],
    ["a style attribute with spaces around the equals sign", '<p style = "color:red">x</p>'],
    ["a style attribute in capitals", '<p STYLE="color:red">x</p>'],
    ["a style attribute on its own line", '<p\nstyle="color:red">x</p>'],
    ["a style element", "<style>p{color:red}</style>"],
    ["a style element with attributes", '<style media="all">p{color:red}</style>'],
    ["a style element in capitals", "<STYLE>p{color:red}</STYLE>"],
  ])("finds %s", (_name, body) => {
    expect(csp.findInlineStyle(page(body))).not.toBeNull();
  });

  it("returns the text it matched", () => {
    expect(csp.findInlineStyle(page("<p style='color:red'>x</p>"))).toBe(" style='");
  });

  it("ignores the text style= inside an inline script", () => {
    const data = 'self.__next_f.push([1,"\\u003cdiv style=\\"color:red\\"\\u003e and <div style=\'a\'> and <style>"])';
    expect(csp.findInlineStyle(page(`<script>${data}</script>`))).toBeNull();
  });

  it("ignores the text inside a script that has attributes, in any letter case", () => {
    expect(csp.findInlineStyle(page('<SCRIPT type="application/json">{"html":"<p style=\'a\'>"}</SCRIPT>'))).toBeNull();
  });

  it.each([
    ["<SCRIPT>a()</SCRIPT>", "a()"],
    ["<script>a()</script >", "a()"],
    ['<script data-x="a>b">c()</script>', "c()"],
    ['<Script type="application/json">{"html":"<p style=\'a\'>"}</Script>', '{"html":"<p style=\'a\'>"}'],
  ])("leaves out of the style scan only text that gets a hash: %s", (script, code) => {
    const html = page(`${script}<p style="x">y</p>`);
    expect(csp.findInlineStyle(page(script))).toBeNull();
    expect(csp.findInlineStyle(html)).toBe(' style="');
    expect(csp.inlineScriptHashes(html)).toEqual([sha(code)]);
  });

  it("still finds a style attribute that sits between 2 scripts", () => {
    expect(csp.findInlineStyle(page('<script>a()</script><p style="x">y</p><script>b()</script>'))).toBe(' style="');
  });

  it("ignores escaped code in visible text", () => {
    const body = "<pre><code>&lt;div style=&quot;color:red&quot;&gt; &lt;div style=&#x27;a&#x27;&gt; &lt;style&gt; &lt;/script&gt;</code></pre>";
    expect(csp.findInlineStyle(page(body))).toBeNull();
  });

  it("ignores attribute and class names that only hold the word style", () => {
    expect(csp.findInlineStyle(page('<link rel="stylesheet" href="/a.css"/><p data-style="x" class="styled style">stylesheet style</p>'))).toBeNull();
  });
});

describe("addPolicy", () => {
  it("puts the policy right after the charset tag, with the page's hashes", () => {
    const html = page('<script>one()</script><script src="/x.js"></script>');
    const result = csp.addPolicy(html);
    const meta = `<meta http-equiv="Content-Security-Policy" content="${csp.policyFor([sha("one()")])}"/>`;
    expect(result).toBe(html.replace(CHARSET, `${CHARSET}${meta}`));
    expect(result.indexOf(meta)).toBeLessThan(result.indexOf("<script"));
  });

  it("changes nothing else in the page", () => {
    const html = page("<script>one()</script><p>$&amp; $1 text</p>");
    const result = csp.addPolicy(html);
    expect(result.replace(/<meta http-equiv="Content-Security-Policy"[^>]*\/>/, "")).toBe(html);
  });

  it("refuses a page that already has a policy", () => {
    expect(() => csp.addPolicy(csp.addPolicy(page("")))).toThrow(/already has a policy/);
  });

  it("refuses a page with no charset tag", () => {
    expect(() => csp.addPolicy("<html><head></head><body></body></html>")).toThrow(/no charset tag/);
  });

  it.each([
    ["double-quoted", '<p style="a">x</p>'],
    ["single-quoted", "<p style='a'>x</p>"],
  ])("refuses a page with a %s inline style", (_name, body) => {
    expect(() => csp.addPolicy(page(body))).toThrow(/inline style/);
  });

  it("accepts a page whose script data holds lesson code with style=, a script tag, ${ and backticks", () => {
    const data = 'self.__next_f.push([1,"\\u003cscript\\u003e`${x}`\\u003c/script\\u003e \\u003cp style=\'a\'\\u003e"])';
    const html = page(`<pre><code>&lt;script&gt;\`\${x}\`&lt;/script&gt;</code></pre><script>${data}</script>`);
    expect(csp.addPolicy(html)).toContain(`'sha256-${sha(data)}'`);
  });
});

describe("main", () => {
  let directory = "";
  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  function makeOut(files: Record<string, string>): string {
    directory = mkdtempSync(join(tmpdir(), "add-csp-hashes-"));
    for (const [name, content] of Object.entries(files)) {
      mkdirSync(join(directory, name, ".."), { recursive: true });
      writeFileSync(join(directory, name), content);
    }
    return directory;
  }

  it("writes a policy into every HTML file under the folder and leaves other files alone", async () => {
    const root = makeOut({
      "index.html": page("<script>one()</script>"),
      "lessons/m1/index.html": page("<script>one()</script><script>two()</script>"),
      "sw-notes.txt": "<p style='a'>",
    });
    const lines: string[] = [];
    await expect(csp.main(root, (line) => lines.push(line))).resolves.toEqual({ pages: 2, scripts: 3 });
    expect(readFileSync(join(root, "index.html"), "utf8")).toBe(csp.addPolicy(page("<script>one()</script>")));
    expect(readFileSync(join(root, "lessons/m1/index.html"), "utf8")).toContain(`'sha256-${sha("two()")}'`);
    expect(readFileSync(join(root, "sw-notes.txt"), "utf8")).toBe("<p style='a'>");
    expect(lines).toEqual(["add-csp-hashes: wrote a policy into 2 pages, 3 inline script hashes in all."]);
  });

  it("fails when the folder has no HTML file", async () => {
    await expect(csp.main(makeOut({ "a.txt": "x" }), () => {})).rejects.toThrow(/no HTML files/);
  });

  it("fails when the folder does not exist", async () => {
    directory = mkdtempSync(join(tmpdir(), "add-csp-hashes-"));
    await expect(csp.main(join(directory, "missing"), () => {})).rejects.toThrow(/ENOENT/);
  });

  it("names the page that holds an inline style", async () => {
    const root = makeOut({ "index.html": page(""), "about/index.html": page("<p style='a'>x</p>") });
    await expect(csp.main(root, () => {})).rejects.toThrow(/about[/\\]index\.html has an inline style/);
  });
});
