import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BASE_PATH, SITE_NAME } from "@/lib/site-config";

const PUBLIC = fileURLToPath(new URL("../../../public", import.meta.url));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SCOPE = `${BASE_PATH}/`;

interface ManifestIcon {
  src: string;
  sizes: string;
  type: string;
  purpose: string;
}

interface Manifest {
  [field: string]: unknown;
  icons?: ManifestIcon[];
}

const TEXT = readFileSync(`${PUBLIC}/manifest.webmanifest`, "utf8");

function readManifest(): Manifest {
  return JSON.parse(TEXT) as Manifest;
}

function readIcons(): ManifestIcon[] {
  return readManifest().icons ?? [];
}

/** The file in public/ that a site URL under the base path is served from. */
function fileFor(src: string): string {
  return `${PUBLIC}${src.slice(BASE_PATH.length)}`;
}

/** Read a PNG's width and height from its IHDR chunk, which always comes first. */
function readPngHeader(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error(`${file} does not start with the PNG signature.`);
  if (bytes.toString("latin1", 12, 16) !== "IHDR") throw new Error(`${file} does not start with an IHDR chunk.`);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("the manifest fields", () => {
  it("has exactly the fields the spec lists", () => {
    expect(Object.keys(readManifest()).sort()).toEqual(
      ["background_color", "description", "display", "icons", "id", "lang", "name", "scope", "short_name", "start_url", "theme_color"].sort(),
    );
  });

  it("names the site", () => {
    const manifest = readManifest();
    expect(manifest.name).toBe(SITE_NAME);
    expect(manifest.short_name).toBe("FSAD");
  });

  it("carries a description of the course", () => {
    const { description } = readManifest();
    expect(typeof description).toBe("string");
    expect(description as string).toMatch(/^classHuman AI FSAD, full stack agentic developer, /);
  });

  it("is an English standalone app", () => {
    const manifest = readManifest();
    expect(manifest.lang).toBe("en");
    expect(manifest.display).toBe("standalone");
  });

  it("keeps its id, start URL and scope at the base path", () => {
    const manifest = readManifest();
    expect([manifest.id, manifest.start_url, manifest.scope]).toEqual([SCOPE, SCOPE, SCOPE]);
  });

  it("uses the light background and the first stage color", () => {
    const manifest = readManifest();
    expect(manifest.background_color).toBe("#ffffff");
    expect(manifest.theme_color).toBe("#0a5cff");
  });

  it("writes the base path in 6 places and no other site path", () => {
    expect(TEXT.split(BASE_PATH)).toHaveLength(7);
    const paths = TEXT.match(/"\/[^"]*"/g) ?? [];
    expect(paths).toHaveLength(6);
    for (const path of paths) expect(path.startsWith(`"${SCOPE}`), path).toBe(true);
  });
});

describe("the manifest icons", () => {
  it("lists a 192 and a 512 icon for any use and a 512 maskable icon", () => {
    expect(readIcons().map(({ sizes, purpose }) => `${sizes} ${purpose}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  });

  it("keeps the maskable art in its own file", () => {
    const icons = readIcons();
    expect(new Set(icons.map(({ src }) => src)).size).toBe(icons.length);
  });

  it("gives every icon as a PNG under the base path", () => {
    for (const icon of readIcons()) {
      expect(icon.type, icon.src).toBe("image/png");
      expect(icon.src, icon.src).toMatch(new RegExp(`^${BASE_PATH}/icons/[a-z0-9-]+\\.png$`));
    }
  });

  it("points every icon at a file whose pixel size matches the manifest", () => {
    for (const icon of readIcons()) {
      const file = fileFor(icon.src);
      expect(existsSync(file), icon.src).toBe(true);
      const { width, height } = readPngHeader(file);
      expect(`${width}x${height}`, icon.src).toBe(icon.sizes);
    }
  });
});

describe("the icons the pages link", () => {
  it.each([
    ["apple-touch-icon-180.png", 180],
    ["favicon-32.png", 32],
  ])("has %s as a square PNG of %i pixels", (name, size) => {
    const { width, height } = readPngHeader(`${PUBLIC}/icons/${name}`);
    expect([width, height]).toEqual([size, size]);
  });

  it("holds the 5 icon files and nothing else", () => {
    expect(readdirSync(`${PUBLIC}/icons`).sort()).toEqual(["apple-touch-icon-180.png", "favicon-32.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png"]);
  });
});
