/** The stage color table: each stage's colors and the contrast figures the design states for them. The tests hold the CSS to it. */
export interface StageRow {
  readonly id: string;
  /** `--c-fill` in both themes, and `--c-line` in light. */
  readonly fill: string;
  /** `--c-line` in dark. */
  readonly darkLine: string;
  readonly whiteOnFill: string;
  readonly darkLineOnAlt: string;
  readonly darkLineOnTint: string;
}

const row = (id: string, fill: string, darkLine: string, whiteOnFill: string, darkLineOnAlt: string, darkLineOnTint: string): StageRow => ({
  id,
  fill,
  darkLine,
  whiteOnFill,
  darkLineOnAlt,
  darkLineOnTint,
});

export const STAGE_TABLE: readonly StageRow[] = [
  row("wake-the-rookery", "#0a5cff", "#3e7eff", "5.27", "4.69", "4.22"),
  row("live-without-earth", "#c04a00", "#d75f24", "4.98", "4.62", "4.17"),
  row("dig-the-vault", "#00804a", "#2b955e", "5.02", "4.63", "4.18"),
  row("raise-the-second-nest", "#9a6500", "#af7824", "4.96", "4.61", "4.15"),
  row("open-the-earth-link", "#d9261c", "#f14234", "4.95", "4.63", "4.18"),
  row("first-light", "#b8369a", "#d451b3", "5.21", "4.68", "4.22"),
  row("north-relay", "#7a3cff", "#8b6afe", "5.36", "4.65", "4.19"),
  row("east-relay", "#007a87", "#2c919e", "5.08", "4.70", "4.24"),
  row("west-relay", "#c2185b", "#e84579", "5.87", "4.63", "4.17"),
];
