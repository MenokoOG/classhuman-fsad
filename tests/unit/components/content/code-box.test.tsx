// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeBox } from "@/components/content/code-box";
import { CopyButton } from "@/components/content/copy-button";
import * as highlight from "@/content/highlight-code";
import { cleanup, render } from "../../../helpers/render";
import { dom, markup } from "./support/render-content";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const box = (code: string, caption = "server/app.py"): HTMLElement => dom(<CodeBox id="f-z9-1" caption={caption} code={code} lang="python" />);

describe("CodeBox", () => {
  it("is a figure with the caption, the line count, a copy button and the highlighted code", () => {
    const host = box('print("hi")\n');
    const figure = host.querySelector("figure");
    expect(figure?.id).toBe("f-z9-1");
    expect(figure?.className).toBe("code-box");
    expect(figure?.querySelector("figcaption code")?.textContent).toBe("server/app.py");
    expect(figure?.querySelector(".line-count")?.textContent).toBe("1 line");
    expect(figure?.querySelector("button")?.getAttribute("aria-label")).toBe("Copy: server/app.py");
    expect(figure?.querySelector("pre code")?.textContent).toBe('print("hi")\n');
    expect(figure?.querySelector("pre code .hljs-built_in")?.textContent).toBe("print");
  });

  it.each([
    ["a", "1 line"],
    ["a\n", "1 line"],
    ["a\nb", "2 lines"],
    ["a\nb\n", "2 lines"],
    ["a\n\n", "2 lines"],
    ["a\n\nb\n", "3 lines"],
  ])("counts the lines of %j as %s: 1 final newline isn't a line", (code, count) => {
    expect(box(code).querySelector(".line-count")?.textContent).toBe(count);
  });

  it("lets a keyboard scroll the code, under a name taken from the caption", () => {
    const pre = box("x = 1").querySelector("pre");
    expect(pre?.getAttribute("tabindex")).toBe("0");
    expect(pre?.getAttribute("role")).toBe("group");
    expect(pre?.getAttribute("aria-label")).toBe("server/app.py, code");
  });

  it("shows code that holds markup as text, and only spans with a class inside the code", () => {
    const code = 'print("</script>", "<!--", "${x}", "&lt;", `tick`)\n';
    const host = box(code);
    expect(host.querySelector("pre code")?.textContent).toBe(code);
    expect(host.querySelectorAll("script")).toHaveLength(0);
    const inside = [...(host.querySelector("pre code")?.querySelectorAll("*") ?? [])];
    expect(inside.every((each) => each.tagName === "SPAN" && each.className !== "" && each.attributes.length === 1)).toBe(true);
  });

  it("shows a language with no grammar as plain, escaped text", () => {
    const host = dom(<CodeBox caption="main.bicep" code={"param a string = '<b>'"} lang="bicep" />);
    expect(host.querySelector("pre code")?.innerHTML).toBe("param a string = '&lt;b&gt;'");
    expect(host.querySelector("pre code")?.children).toHaveLength(0);
    expect(host.querySelector("figure")?.hasAttribute("id")).toBe(false);
  });

  it("is marked as a command when it is one, with the language as its caption", () => {
    const host = dom(<CodeBox caption="bash" code="uv run pytest -q" lang="bash" command />);
    expect(host.querySelector("figure")?.className).toBe("code-box command");
    expect(host.querySelector("figcaption code")?.textContent).toBe("bash");
    expect(host.querySelector("pre")?.getAttribute("aria-label")).toBe("bash, code");
  });

  it("hands the copy button the code exactly as written", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const code = "a\u00a0b\n\tc\n";
    const container = render(<CodeBox caption="x.py" code={code} lang="python" />);
    await act(async () => container.querySelector("button")?.click());
    expect(writeText).toHaveBeenCalledWith(code);
  });

  it("names the code when the highlighter's output fails its check, so the build stops at the right file", () => {
    vi.spyOn(highlight, "highlightCode").mockImplementation(() => {
      throw new Error("Highlighted code failed the tag guard at offset 3");
    });
    expect(() => markup(<CodeBox id="f-z9-1" caption="server/app.py" code="x" lang="python" />)).toThrow(
      "f-z9-1 (server/app.py): Highlighted code failed the tag guard at offset 3",
    );
    expect(() => markup(<CodeBox caption="bash" code="x" lang="bash" command />)).toThrow("bash: Highlighted code failed the tag guard at offset 3");
  });

  it("names the code when what the highlighter throws is no Error", () => {
    vi.spyOn(highlight, "highlightCode").mockImplementation(() => {
      throw "no grammar";
    });
    expect(() => markup(<CodeBox caption="infra/main.bicep" code="x" lang="bicep" />)).toThrow("infra/main.bicep: no grammar");
  });

  it("writes no inline style", () => {
    expect(markup(<CodeBox caption="a.css" code="a { color: red }" lang="css" />)).not.toMatch(/\sstyle=/);
  });
});

describe("raw HTML in the source", () => {
  /** Every file under `folder`, deep. */
  const filesUnder = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(folder, entry.name)) : [join(folder, entry.name)]));

  it("is set in exactly 1 place, the code box, and nowhere else under src/", () => {
    const uses = filesUnder("src").filter((file) => /dangerouslySetInnerHTML=/.test(readFileSync(file, "utf8")));
    expect(uses).toEqual([join("src", "components", "content", "code-box.tsx")]);
    expect(readFileSync(uses[0] as string, "utf8").match(/dangerouslySetInnerHTML=/g)).toHaveLength(1);
  });

  it("is never passed a style prop, in any component", () => {
    expect(filesUnder("src").filter((file) => /\sstyle=\{/.test(readFileSync(file, "utf8")))).toEqual([]);
  });
});

describe("CopyButton", () => {
  it("copies the text and says so, then resets after 1,500 ms", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const container = render(<CopyButton text="print(1)" what="boot.py" />);
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("Copy: boot.py");
    expect(container.querySelector("button")?.getAttribute("type")).toBe("button");
    await act(async () => container.querySelector("button")?.click());
    expect(writeText).toHaveBeenCalledWith("print(1)");
    expect(container.textContent).toBe("Copied");
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("Copied: boot.py");
    act(() => vi.advanceTimersByTime(1499));
    expect(container.textContent).toBe("Copied");
    act(() => vi.advanceTimersByTime(1));
    expect(container.textContent).toBe("Copy");
  });

  it("says so when the browser refuses the clipboard, then resets", async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    const container = render(<CopyButton text="x" what="sample" />);
    await act(async () => container.querySelector("button")?.click());
    expect(container.textContent).toBe("Select it");
    act(() => vi.advanceTimersByTime(1500));
    expect(container.textContent).toBe("Copy");
  });

  it("says so where the browser has no clipboard at all", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    const container = render(<CopyButton text="x" what="sample" />);
    await act(async () => container.querySelector("button")?.click());
    expect(container.textContent).toBe("Select it");
  });

  it("announces the change politely", () => {
    const container = render(<CopyButton text="x" what="sample" />);
    expect(container.querySelector("button span")?.getAttribute("aria-live")).toBe("polite");
  });
});
