import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { ContentManifest, Manifest } from "./manifest-types";

const KEYS = ["formatVersion", "source", "totals", "lessons", "stages", "pages", "map", "hero", "exceptions"];

/**
 * Read the committed `manifest.json`. Only the top of its shape is checked
 * here: the parity test compares every value below it.
 *
 * @throws Error when the file isn't a version 1 manifest with exactly the 9 top-level keys.
 */
export function readManifest(): Manifest {
  const parsed: unknown = JSON.parse(readFileSync(fileURLToPath(new URL("manifest.json", import.meta.url)), "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("manifest.json isn't an object");
  const keys = Object.keys(parsed);
  if (keys.length !== KEYS.length || KEYS.some((key) => !keys.includes(key))) throw new Error(`manifest.json has the keys ${keys.join(", ")}; expected ${KEYS.join(", ")}`);
  if (!("formatVersion" in parsed) || parsed.formatVersion !== 1) throw new Error("manifest.json isn't format version 1");
  return parsed as Manifest;
}

/** A manifest without the 2 values the content files can't give: the source page's own hash and the hero's. */
export function contentPart(manifest: Manifest): ContentManifest {
  const { formatVersion, totals, lessons, stages, pages, map, exceptions } = manifest;
  return { formatVersion, totals, lessons, stages, pages, map, exceptions };
}
