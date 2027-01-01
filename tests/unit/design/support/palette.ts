import { mixOklab, parseColor, type Color } from "./color-math";
import { readSheet, valueOf, type Theme } from "./read-css";
import { STAGE_TABLE } from "./stage-table";

export const THEMES: readonly Theme[] = ["light", "dark"];

const tokens = readSheet("tokens.css");
const stages = readSheet("stages.css");

/** A token of tokens.css as a color, in one theme. */
export const token = (theme: Theme, name: string): Color => parseColor(valueOf(tokens, ":root", theme, name));

/** A mix percentage token such as `--tint`, as a number. */
export function percent(theme: Theme, name: string): number {
  const value = valueOf(tokens, ":root", theme, name);
  if (!/^\d+%$/.test(value)) throw new Error(`${name} should be a whole percentage, and it's "${value}".`);
  return Number.parseInt(value, 10);
}

export interface StageColors {
  readonly id: string;
  readonly fill: Color;
  readonly line: Color;
  /** `color-mix(in oklab, var(--c-line) X%, var(--bg))` for the 3 mix tokens. */
  readonly tint: Color;
  readonly soft: Color;
  readonly wash: Color;
}

/** The 9 stages as the browser would resolve them in one theme. */
export function stageColors(theme: Theme): StageColors[] {
  const bg = token(theme, "--bg");
  return STAGE_TABLE.map(({ id }) => {
    const selector = `.stage-${id}`;
    const line = parseColor(valueOf(stages, selector, theme, "--c-line"));
    const mixed = (name: string): Color => mixOklab(line, percent(theme, name), bg);
    return { id, fill: parseColor(valueOf(stages, selector, theme, "--c-fill")), line, tint: mixed("--tint"), soft: mixed("--soft"), wash: mixed("--wash") };
  });
}

/** Section backgrounds that carry `--ink` text. */
export const INK_SURFACES: readonly string[] = [
  "--bg",
  "--alt",
  "--band-setup",
  "--band-tested",
  "--band-finder",
  "--band-about",
  "--band-map",
  "--check",
  "--note",
  "--note-warn",
  "--note-pause",
];

/** The hero scene's sky, top to bottom, from the source svg's `sky` gradient. The scene is the same in both themes. */
export const HERO_SKY: readonly Color[] = ["#2a0f3d", "#7a2358", "#e2553d", "#ffb347"].map(parseColor);
