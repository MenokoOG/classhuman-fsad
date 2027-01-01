/** Color math for the look tests: WCAG 2.2 contrast, alpha compositing and the OKLab mix that CSS color-mix uses. */
export interface Color {
  /** sRGB channels, 0 to 1. */
  readonly r: number;
  readonly g: number;
  readonly b: number;
  /** Alpha, 0 to 1. */
  readonly a: number;
}

const HEX = /^#([0-9a-f]{6})$/i;
const RGB = /^rgb\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+)\s*)?\)$/;

/** Reads `#rrggbb` or `rgb(r g b / a)`. Anything else is an error, so a token the test can't measure never passes unseen. */
export function parseColor(text: string): Color {
  const value = text.trim();
  const hex = HEX.exec(value);
  if (hex?.[1]) {
    const n = Number.parseInt(hex[1], 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: 1 };
  }
  const rgb = RGB.exec(value);
  if (rgb) {
    return { r: Number(rgb[1]) / 255, g: Number(rgb[2]) / 255, b: Number(rgb[3]) / 255, a: rgb[4] === undefined ? 1 : Number(rgb[4]) };
  }
  throw new Error(`Can't read the color "${text}". Use #rrggbb or rgb(r g b / a).`);
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number): number => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = (c: number): number => Math.min(1, Math.max(0, c));

/** Paints `top` over an opaque `under`. */
export function over(top: Color, under: Color): Color {
  const blend = (t: number, u: number): number => top.a * t + (1 - top.a) * u;
  return { r: blend(top.r, under.r), g: blend(top.g, under.g), b: blend(top.b, under.b), a: 1 };
}

function luminance(color: Color): number {
  if (color.a !== 1) throw new Error("Contrast needs opaque colors. Paint the color over its background first.");
  return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
}

/** The WCAG contrast ratio, 1 to 21. */
export function contrast(first: Color, second: Color): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

type Triple = readonly [number, number, number];

function toOklab(color: Color): Triple {
  const r = toLinear(color.r);
  const g = toLinear(color.g);
  const b = toLinear(color.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([lightness, a, b]: Triple): Color {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: clamp(toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    g: clamp(toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    b: clamp(toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
    a: 1,
  };
}

/** `color-mix(in oklab, first percent%, second)` for opaque colors. */
export function mixOklab(first: Color, percent: number, second: Color): Color {
  const share = percent / 100;
  const a = toOklab(first);
  const b = toOklab(second);
  return fromOklab([a[0] * share + b[0] * (1 - share), a[1] * share + b[1] * (1 - share), a[2] * share + b[2] * (1 - share)]);
}
