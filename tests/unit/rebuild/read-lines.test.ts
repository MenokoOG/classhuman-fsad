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

describe("text a shell would never run", () => {
  it("leaves a comment out of the words, and keeps it in the text for the log", () => {
    const [first, second] = reader.readParts("# later && uv add evil-package\nuv sync # once");
    expect(first).toEqual({ kind: "part", text: "# later && uv add evil-package", words: [] });
    expect(second).toMatchObject({ kind: "part", text: "uv sync # once" });
    expect(second?.kind === "part" ? second.words.map((word) => word.text) : []).toEqual(["uv", "sync"]);
  });

  it("doesn't take a # inside a word or inside quotes for a comment", () => {
    expect(words('echo a#b "c # d" \'e # f\'').map((word) => word.text)).toEqual(["echo", "a#b", "c # d", "e # f"]);
  });

  it("doesn't let a quote inside a comment open a span", () => {
    expect(texts('# don\'t "forget\nuv add needed\n# the "end')).toEqual(['part: # don\'t "forget', "part: uv add needed", 'part: # the "end']);
  });

  it("reads the body of a here-document as 1 span, through the line that ends it", () => {
    expect(reader.readParts("cat > notes.txt <<EOF\nuv add evil-package\nEOF\nuv sync")).toEqual([
      { kind: "quoted", text: "cat > notes.txt <<EOF", lines: 3 },
      expect.objectContaining({ kind: "part", text: "uv sync" }),
    ]);
  });

  it.each([["<<'EOF'", "EOF"], ['<<"EOF"', "EOF"], ["<<-EOF", "\tEOF"], ["<< END_OF_FILE", "END_OF_FILE"], ["<<\\EOF", "EOF"]])("reads the here-document opener %s", (opener, closer) => {
    expect(reader.readParts(`cat ${opener}\nuv add evil-package\n${closer}\nuv sync`).map((part) => part.kind)).toEqual(["quoted", "part"]);
  });

  it("takes a here-document that never ends, or whose end word it can't read, through the end of the fence", () => {
    expect(reader.readParts("cat <<EOF\nuv add evil-package\nuv sync")).toEqual([{ kind: "quoted", text: "cat <<EOF", lines: 3 }]);
    expect(reader.readParts("cat <<$(word)\nuv add evil-package\n$(word)\nuv sync")).toEqual([{ kind: "quoted", text: "cat <<$(word)", lines: 4 }]);
  });

  it("doesn't read <<< or a quoted << as a here-document", () => {
    expect(texts('grep x <<< "text"\nuv sync')).toEqual(['part: grep x <<< "text"', "part: uv sync"]);
    expect(texts('echo "a << b"\nuv sync')).toEqual(['part: echo "a << b"', "part: uv sync"]);
  });

  it("reads a single-quoted command over several lines as 1 span", () => {
    expect(reader.readParts("python -c '\nimport os\nuv add evil-package\n'\nuv sync")).toEqual([
      { kind: "quoted", text: "python -c '", lines: 4 },
      expect.objectContaining({ kind: "part", text: "uv sync" }),
    ]);
  });

  it("keeps && and a double quote inside single quotes in their word", () => {
    expect(texts("echo 'a && uv add evil-package && b' && uv sync")).toEqual(["part: echo 'a && uv add evil-package && b'", "part: uv sync"]);
    expect(texts("echo 'say \"hi' && uv sync\nuv add x")).toEqual(["part: echo 'say \"hi'", "part: uv sync", "part: uv add x"]);
    expect(words("echo 'a $b `c` \\d'")[1]).toEqual({ text: "a $b `c` \\d", raw: "'a $b `c` \\d'", quoted: "all", hit: false });
  });

  it("keeps a single quote inside double quotes as plain text", () => {
    expect(texts('git commit -m "don\'t" && uv sync')).toEqual(['part: git commit -m "don\'t"', "part: uv sync"]);
  });

  it("ends a span only where the quote that opened it closes", () => {
    expect(reader.readParts('python -c "\nprint(\'it\\\'s\')\nx = \'a\'\n" && uv add inside\nuv sync').map((part) => `${part.kind} ${part.kind === "quoted" ? part.lines : part.text}`)).toEqual(["quoted 4", "part uv sync"]);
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
