// @vitest-environment jsdom
import "../components/shell/support/next-links";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RootLayout, { metadata } from "@/app/layout";
import { loadCourse } from "@/content/load-course";

const course = loadCourse();
const source = readFileSync("src/app/layout.tsx", "utf8");
const imports = [...source.matchAll(/^import "([^"]+)";$/gm)].map((match) => match[1] ?? "");

const page = new DOMParser().parseFromString(
  renderToStaticMarkup(
    <RootLayout>
      <main id="main">The page</main>
    </RootLayout>,
  ),
  "text/html",
);

describe("the layout's metadata", () => {
  it("names the site, and gives every page's title the site name after a bar", () => {
    expect(metadata.title).toEqual({ default: "classHuman AI FSAD", template: "%s | classHuman AI FSAD" });
  });

  it("describes the site in the course's own words, the same ones the manifest has", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as { description: string };
    expect(metadata.description).toBe(course.description);
    expect(metadata.description).toBe(manifest.description);
  });

  it("links the manifest and the icons under the base path", () => {
    expect(metadata.manifest).toBe("/classhuman-fsad/manifest.webmanifest");
    expect(metadata.icons).toEqual({
      icon: [
        { url: "/classhuman-fsad/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/classhuman-fsad/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/classhuman-fsad/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }],
    });
  });
});

describe("the layout's imports", () => {
  it("loads the 7 font files the look uses, latin only, from the site itself", () => {
    expect(imports.filter((path) => path.startsWith("@fontsource/"))).toEqual([
      "@fontsource/chakra-petch/latin-600.css",
      "@fontsource/chakra-petch/latin-700.css",
      "@fontsource/figtree/latin-400.css",
      "@fontsource/figtree/latin-600.css",
      "@fontsource/figtree/latin-800.css",
      "@fontsource/jetbrains-mono/latin-400.css",
      "@fontsource/jetbrains-mono/latin-600.css",
    ]);
    expect(source).not.toContain("next/font");
  });

  it("loads the 11 style sheets in the order the cascade needs", () => {
    expect(imports.filter((path) => path.startsWith("@/styles/"))).toEqual(
      ["tokens", "stages", "base", "layout", "hero", "shell", "map", "lesson", "blocks", "code", "progress"].map((name) => `@/styles/${name}.css`),
    );
  });
});

describe("the layout", () => {
  it("is an English page whose first link skips to the content", () => {
    expect(page.documentElement.lang).toBe("en");
    const first = page.body.querySelector("a, button, input");
    expect(first?.className).toBe("skip-link");
    expect(first?.getAttribute("href")).toBe("#main");
    expect(first?.textContent).toBe("Skip to the content");
  });

  it("shows the page, then 1 footer", () => {
    expect(page.querySelector("main#main")?.textContent).toBe("The page");
    expect(page.querySelectorAll("footer.site-footer")).toHaveLength(1);
    const order = [...page.body.querySelectorAll("main, footer")].map((each) => each.tagName);
    expect(order).toEqual(["MAIN", "FOOTER"]);
  });

  it("keeps a place above the page for the update prompt and the storage banner, empty while there's nothing to say", () => {
    const places = [...page.body.querySelectorAll(".update-prompt, .storage-banner")];
    expect(places.map((each) => each.className)).toEqual(["update-prompt", "storage-banner"]);
    expect(places.every((each) => each.getAttribute("role") === "status" && each.textContent === "")).toBe(true);
    expect(places.every((each) => each.compareDocumentPosition(page.querySelector("main") as Node) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it("shows the trainer notes switch and the offline status in the footer", () => {
    const footer = page.querySelector("footer");
    expect(footer?.querySelector("button.notes-toggle")?.textContent).toBe("Trainer notes: off");
    expect(footer?.querySelector(".offline-status")?.getAttribute("role")).toBe("status");
  });

  it("gives the progress units the course's ids and the app version, and no lesson text", () => {
    const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
    expect(source).toContain("toProgressIndex(loadCourse())");
    expect(source).toContain("appVersion={packageJson.version}");
    expect(version).toBe(course.version);
  });
});
