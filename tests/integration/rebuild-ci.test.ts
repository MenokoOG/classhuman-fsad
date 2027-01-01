import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/ci.yml", "utf8");

/** The lines of 1 job: from its `  name:` line to the next job or the end of the file. */
function job(name: string): string[] {
  const lines = workflow.split("\n");
  const start = lines.indexOf(`  ${name}:`);
  if (start === -1) return [];
  const end = lines.findIndex((line, index) => index > start && /^ {2}[a-z][a-z0-9_-]*:\s*$/.test(line));
  return lines.slice(start, end === -1 ? lines.length : end);
}

/** A job's lines without its comments, so a rule can't be met or broken by a comment. */
const code = (lines: readonly string[]): string[] => lines.map((line) => line.replace(/\s+#.*$/, "")).filter((line) => line.trim() !== "" && !line.trim().startsWith("#"));

describe("the rebuild job in CI", () => {
  const lines = job("rebuild");
  const steps = code(lines);
  const text = steps.join("\n");

  it("is its own job, apart from the job that tests and builds the site", () => {
    expect(lines.length).toBeGreaterThan(10);
    expect(job("test").length).toBeGreaterThan(10);
    expect(job("test").join("\n")).not.toContain(lines.slice(1).join("\n"));
    expect(code(job("test")).join("\n")).not.toMatch(/rebuild/);
    expect(text).not.toMatch(/^\s+needs:/m);
  });

  it("stops after 40 minutes", () => {
    expect(steps).toContain("    timeout-minutes: 40");
  });

  it("reads no secret, holds a read-only token and leaves no credential in the checkout", () => {
    expect(text).not.toMatch(/secrets\.|github\.token|GITHUB_TOKEN|id-token/);
    expect(text).toMatch(/^ {4}permissions:\n {6}contents: read$/m);
    expect(text.match(/^\s+[a-z-]+: (?:write|read)$/gm)).toEqual(["      contents: read"]);
    expect(text).toMatch(/persist-credentials: false/);
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
  });

  it("pins each action to a full commit SHA, with the tag in a comment", () => {
    const uses = lines.filter((line) => /^\s+- uses:|^\s+uses:/.test(line));
    expect(uses).toHaveLength(2);
    expect(uses.filter((line) => !/uses: actions\/(?:checkout|setup-node)@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(line))).toEqual([]);
    // The same commits as the job that tests the site, so Dependabot bumps them together.
    const pinned = (from: readonly string[]): string[] => from.filter((line) => /uses: actions\/(?:checkout|setup-node)@/.test(line)).map((line) => line.trim());
    expect(pinned(lines)).toEqual(pinned(job("test")));
  });

  it("writes no cache and uploads nothing, so lesson packages can't reach what another job reads", () => {
    expect(text).toMatch(/package-manager-cache: false/);
    expect(text).not.toMatch(/^\s+cache:/m);
    expect(text).not.toMatch(/actions\/cache|upload-artifact|upload-pages-artifact|deploy-pages/);
  });

  it("runs exactly 3 commands, in order: the site's packages, the tools by hash, the finished-tree rebuild", () => {
    const runs = steps.filter((line) => /^\s+run:/.test(line)).map((line) => line.trim().replace(/^run: /, ""));
    expect(runs).toEqual(["npm ci --ignore-scripts", "node scripts/rebuild.mjs --install-tools", "node scripts/rebuild.mjs --mode finished --repo all"]);
    expect(text).not.toMatch(/curl|wget|sudo|docker|--fresh|--write-locks|continue-on-error/);
  });
});
