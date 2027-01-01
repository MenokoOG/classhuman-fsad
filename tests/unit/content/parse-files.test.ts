import { describe, expect, it } from "vitest";
import { parseFiles } from "@/content/parse-files";
import type { ReferenceFile, RepoName } from "@/content/types";
import { contentError, FILE, linesOf } from "../../fixtures/content/helpers";

const files = (written: string, stageRepo: RepoName = "rookery"): ReferenceFile[] => {
  const lines = linesOf(written);
  return parseFiles(FILE, lines, 1, lines.length, { lessonId: "w0", stageRepo });
};
const ONE = '```file id="f-w0-1" path="server/app.py" lang="python"\nprint(1)\n```\n';

describe("parseFiles", () => {
  it("reads a file fence, with the stage's repo when the fence names none", () => {
    expect(files(ONE)).toEqual([{ id: "f-w0-1", path: "server/app.py", label: null, lang: "python", repo: "rookery", append: false, code: "print(1)", line: 1 }]);
    expect(files(ONE, "rookery-ts")[0]?.repo).toBe("rookery-ts");
  });

  it("reads label, append and the other repo", () => {
    const written = '```file id="f-w0-1" path="pyproject.toml" lang="toml" label="pyproject.toml (add at the end)" append\n[[tool.mypy.overrides]]\n```\n\n```file id="f-w0-2" path="rookery-ts/src/a.ts" lang="typescript" repo="rookery-ts"\nexport {};\n```\n';
    expect(files(written)).toEqual([
      { id: "f-w0-1", path: "pyproject.toml", label: "pyproject.toml (add at the end)", lang: "toml", repo: "rookery", append: true, code: "[[tool.mypy.overrides]]", line: 1 },
      { id: "f-w0-2", path: "rookery-ts/src/a.ts", label: null, lang: "typescript", repo: "rookery-ts", append: false, code: "export {};", line: 5 },
    ]);
  });

  it("round-trips code that ends with a newline and code that doesn't", () => {
    const [withNewline, without] = files('```file id="f-w0-1" path="a.py" lang="python"\nx = 1\n\n```\n\n```file id="f-w0-2" path="b.py" lang="python"\nx = 1\n```\n');
    expect(withNewline?.code).toBe("x = 1\n");
    expect(without?.code).toBe("x = 1");
  });

  it("keeps markup-like text, a backtick and an entity as written", () => {
    const code = "</script> <!-- ${x} `tick` &lt; &amp;lt;";
    expect(files(`\`\`\`file id="f-w0-1" path="a.html" lang="html"\n${code}\n\`\`\`\n`)[0]?.code).toBe(code);
  });

  it("keeps a no-break space, a thin space and a look-alike hyphen, with the flag", () => {
    const code = "a\u00a0b\u2009c\u2010d";
    expect(files(`\`\`\`file id="f-w0-1" path="a.md" lang="markdown" nonascii\n${code}\n\`\`\`\n`)[0]?.code).toBe(code);
    expect(contentError(() => files(`\`\`\`file id="f-w0-1" path="a.md" lang="markdown"\n${code}\n\`\`\`\n`))).toMatchObject({ line: 1, field: "file" });
  });

  it("holds a 3-backtick fence inside a 4-backtick one", () => {
    expect(files('````file id="f-w0-1" path="README.md" lang="markdown"\n```bash\nls\n```\n````\n')[0]?.code).toBe("```bash\nls\n```");
  });

  it("returns nothing for an empty section, and reads only its range", () => {
    expect(files("\n\n")).toEqual([]);
    const lines = linesOf(`text\n\n${ONE}\ntext\n`);
    expect(parseFiles(FILE, lines, 3, 6, { lessonId: "w0", stageRepo: "rookery" })).toHaveLength(1);
  });

  it("leaves the id shape, the path and the lang-for-path match to the validator", () => {
    expect(files('```file id="nope" path="../x.py" lang="json"\nx\n```\n')[0]).toMatchObject({ id: "nope", path: "../x.py", lang: "json" });
  });

  it.each([
    ["A paragraph.\n", 1, "file", "prose"],
    ['```cmd lang="bash"\nls\n```\n', 1, "cmd", "a cmd fence"],
    [":::facts\nBuild :: x\n:::\n", 1, "file", "a container"],
    ['```file path="a.py" lang="python"\nx\n```\n', 1, "file", "no id"],
    ['```file id="f-w0-1" lang="python"\nx\n```\n', 1, "file", "no path"],
    ['```file id="f-w0-1" path="a.py"\nx\n```\n', 1, "file", "no lang"],
    ['```file id="f-w0-1" path="a.py" lang="ini"\nx\n```\n', 1, "file", "an unknown lang"],
    ['```file id="f-w0-1" path="a.py" lang="python" title="x"\nx\n```\n', 1, "file", "an unknown attribute"],
    ['```file id="f-w0-1" path="a.py" lang="python" new\nx\n```\n', 1, "file", "an unknown flag"],
    ['```file id="f-w0-1" path="a.py" lang="python" repo="other"\nx\n```\n', 1, "file", "an unknown repo"],
    ['```file id="f-w0-1" path="a.py" lang="python" repo="rookery"\nx\n```\n', 1, "file", "the stage's own repo"],
    ['```file id="f-w0-1" path="a.py" lang="python"\n```\n', 1, "file", "empty code"],
    ['```file id="f-w0-1" path="a.py" lang="python"\nx\n', 1, "fence", "an unclosed fence"],
    [`${ONE}${ONE}`, 4, "file", "no blank line between fences"],
    [`${ONE}\n\nText.\n`, 6, "file", "prose after a fence"],
  ])("rejects %j at line %i, field %s (%s)", (written, line, field) => {
    expect(contentError(() => files(written))).toMatchObject({ file: FILE, line, field });
  });

  it("rejects a fence that runs past its range", () => {
    expect(contentError(() => parseFiles(FILE, linesOf(ONE), 1, 2, { lessonId: "w0", stageRepo: "rookery" }))).toMatchObject({ line: 1, field: "file" });
  });
});
