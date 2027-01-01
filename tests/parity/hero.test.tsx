import { createHash } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HeroScene } from "@/design/hero-scene";
import { readManifest } from "./read-manifest";

interface Tag { readonly name: string; readonly attrs: readonly (readonly [string, string])[] }

const START_TAG = /<([A-Za-z][A-Za-z0-9]*)((?:\s+[^\s"=<>/]+="[^"]*")*)\s*\/?>/g;
const ATTRIBUTE = /([^\s"=<>/]+)="([^"]*)"/g;

/** Every start tag of the markup React wrote, in document order. */
function startTags(markup: string): Tag[] {
  return [...markup.matchAll(START_TAG)].map((tag) => ({
    name: tag[1] as string,
    attrs: [...(tag[2] as string).matchAll(ATTRIBUTE)].map((attribute) => [attribute[1] as string, attribute[2] as string] as const),
  }));
}

/** The scene's one hashed form: 1 line per element, its tag name and then its attributes sorted by name. */
function heroText(tags: readonly Tag[]): string {
  return tags
    .map((tag) => tag.name + [...tag.attrs].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([name, value]) => ` ${name}="${value}"`).join(""))
    .join("\n");
}

const markup = renderToStaticMarkup(<HeroScene />);
const tags = startTags(markup);

describe("HeroScene", () => {
  it("renders the source page's scene: its hash equals the manifest's", () => {
    const [root, ...rest] = tags;
    expect(root?.attrs).toContainEqual(["focusable", "false"]);
    // The component adds `focusable` to the root. The source svg doesn't have it, so the hash leaves it out.
    const source = [{ name: root?.name ?? "", attrs: (root?.attrs ?? []).filter(([name]) => name !== "focusable") }, ...rest];
    expect(createHash("sha256").update(heroText(source), "utf8").digest("hex")).toBe(readManifest().hero);
  });

  it("is 1 svg whose root keeps the source's 3 attributes", () => {
    expect(markup.startsWith('<svg viewBox="0 0 1440 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">')).toBe(true);
    expect(markup.endsWith("</svg>")).toBe(true);
    expect(tags.filter((tag) => tag.name === "svg")).toHaveLength(1);
    // Every < in the markup opens or closes a tag this test read, so no element escaped the hash.
    expect(markup.split("<").length - 1).toBe(tags.length + (markup.match(/<\//g) ?? []).length);
    expect(markup).not.toContain("&");
  });

  it("carries no style, script or event attribute, and no link out", () => {
    const names = new Set(tags.flatMap((tag) => tag.attrs.map(([name]) => name)));
    expect([...names].filter((name) => name === "style" || name.startsWith("on") || name.startsWith("xlink") || name === "xmlns")).toEqual([]);
    expect(tags.map((tag) => tag.name)).not.toContain("script");
    expect(tags.flatMap((tag) => tag.attrs).filter(([name]) => name === "href").map(([, value]) => value)).toEqual(Array(4).fill("#hero-bird"));
  });

  it("prefixes its 5 ids and the 6 places that point at them", () => {
    const values = tags.flatMap((tag) => tag.attrs);
    expect(values.filter(([name]) => name === "id").map(([, value]) => value)).toEqual(["hero-sky", "hero-dome", "hero-tw", "hero-sun", "hero-bird"]);
    const urls = values.map(([, value]) => value).filter((value) => value.includes("url("));
    expect(urls).toHaveLength(6);
    expect(urls.every((value) => /^url\(#hero-(sky|dome|tw|sun)\)$/.test(value))).toBe(true);
  });

  it("marks the birds group with a class, so the page can hide it on a narrow screen", () => {
    expect(tags.filter((tag) => tag.attrs.some(([name, value]) => name === "class" && value === "birds")).map((tag) => tag.name)).toEqual(["g"]);
  });
});
