import { describe, expect, it } from "vitest";

interface Word { readonly text: string; readonly raw: string; readonly quoted: "none" | "all" | "part"; readonly hit: boolean }
type Part = { readonly kind: "part"; readonly text: string; readonly words: readonly Word[] } | { readonly kind: "quoted"; readonly text: string; readonly lines: number };

/** The script's exports. It is plain JavaScript, so its shape is written down here. */
interface ReadLines { readParts(code: string): Part[] }

// Loaded by URL because the project does not type-check JavaScript files.
const reader = (await import(/* @vite-ignore */ new URL("../../../scripts/rebuild/read-lines.mjs", import.meta.url).href)) as ReadLines;

const texts = (code: string): string[] => reader.readParts(code).map((part) => `${part.kind}: ${part.text}`);
const words = (line: string): readonly Word[] => {
  const [part] = reader.readParts(line);
  if (part?.kind !== "part") throw new Error(`no command part in: ${line}`);
  return part.words;
};

describe("readParts", () => {
  it("reads each line as a part and leaves out blank lines", () => {
    expect(texts("uv --version\n\nnode -v\n   \nnpm -v")).toEqual(["part: uv --version", "part: node -v", "part: npm -v"]);
  });

  it("splits a line on && into parts", () => {
    expect(texts("mkdir -p ~/dev/rookery && cd ~/dev/rookery")).toEqual(["part: mkdir -p ~/dev/rookery", "part: cd ~/dev/rookery"]);
    expect(texts("npm run check && npm test && npm run evals")).toHaveLength(3);
  });

  it("keeps && inside double quotes in its word", () => {
    expect(texts('git commit -m "a && b" && git status')).toEqual(['part: git commit -m "a && b"', "part: git status"]);
  });

  it("joins a line that ends in a backslash with the next line", () => {
    const code = 'uv add "openai>=3.77,<4" "azure-identity>=1.27,<2" \\\n  "pyjwt[crypto]>=2.15,<3"\nuv add --dev types-requests';
    expect(texts(code)).toEqual(['part: uv add "openai>=3.77,<4" "azure-identity>=1.27,<2" "pyjwt[crypto]>=2.15,<3"', "part: uv add --dev types-requests"]);
    expect(texts("az bicep build --file infra/azure/main.bicep \\\n  --outfile infra/azure/main.json")).toEqual(["part: az bicep build --file infra/azure/main.bicep --outfile infra/azure/main.json"]);
  });

  it("joins 3 lines in a row, and keeps a last line that ends in a backslash", () => {
    expect(texts("a \\\n b \\\n c")).toEqual(["part: a b c"]);
    expect(texts("a \\")).toEqual(["part: a \\"]);
  });

  it("reads a quoted command that runs over several lines as 1 span, so its body is never read as commands", () => {
    const code = 'ollama pull granite4.1:3b\nuv run python -c "\nimport asyncio\nprint(asyncio.run(main()))\n"\ncurl -s http://127.0.0.1:1234/v1/models';
    expect(reader.readParts(code)).toEqual([
      expect.objectContaining({ kind: "part", text: "ollama pull granite4.1:3b" }),
      { kind: "quoted", text: 'uv run python -c "', lines: 4 },
      expect.objectContaining({ kind: "part", text: "curl -s http://127.0.0.1:1234/v1/models" }),
    ]);
  });

  it("reads 2 quoted spans in 1 fence apart", () => {
    const code = 'python -c "\nimport os\n"\nexport A=1\npython -c "\nimport sys\n"';
    expect(texts(code)).toEqual(['quoted: python -c "', "part: export A=1", 'quoted: python -c "']);
  });

  it("takes a quoted span that never closes through the end of the fence", () => {
    expect(reader.readParts('python -c "\nimport os\nuv add requests')).toEqual([{ kind: "quoted", text: 'python -c "', lines: 3 }]);
  });

  it("doesn't count a quote that a backslash escapes", () => {
    expect(texts('echo "say \\"hi\\"" >> .gitignore')).toEqual(['part: echo "say \\"hi\\"" >> .gitignore']);
  });
});

describe("the words of a part", () => {
  it("removes double quotes and says how much of the word they held", () => {
    expect(words('git commit -m "Setup: strict mypy"').map((word) => [word.text, word.quoted])).toEqual([["git", "none"], ["commit", "none"], ["-m", "none"], ["Setup: strict mypy", "all"]]);
    expect(words('a"b c"d').map((word) => [word.text, word.quoted, word.raw])).toEqual([["ab cd", "part", 'a"b c"d']]);
    expect(words('echo ""')[1]).toEqual({ text: "", raw: '""', quoted: "all", hit: false });
  });

  it("treats < and > inside double quotes as plain text", () => {
    const spec = words('uv add "anthropic>=2.19,<3"')[2];
    expect(spec).toEqual({ text: "anthropic>=2.19,<3", raw: '"anthropic>=2.19,<3"', quoted: "all", hit: false });
  });

  it.each(["$HOME", "`id`", "a;b", "a|b", "<in", ">out", ">>", "$(date", "x\\ y", "\\n"])("marks the bare word %s as a hit", (text) => {
    expect(words(`cmd ${text}`)[1]?.hit).toBe(true);
  });

  it.each(['"$HOME"', '"`id`"', '"a\\$b"'])("marks the quoted word %s as a hit", (text) => {
    expect(words(`cmd ${text}`)[1]?.hit).toBe(true);
  });

  it.each(['"a;b"', '"a|b"', '"(x)"', '"a > b"', "plain", "--dev", "@nestjs/common@^12", "~/dev/rookery-ts/{src,test,scripts}", "pyjwt[crypto]", '"a\\nb"'])("reads %s as a word with no hit", (text) => {
    expect(words(`cmd ${text}`)[1]?.hit).toBe(false);
  });

  it("keeps a backslash inside quotes unless it escapes a quote, a backslash, a dollar or a backtick", () => {
    expect(words('echo "a\\nb"')[1]?.text).toBe("a\\nb");
    expect(words('echo "a\\"b"')[1]?.text).toBe('a"b');
  });
});
