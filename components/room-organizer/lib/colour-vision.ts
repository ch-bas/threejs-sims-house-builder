/**
 * Colour-blind-safe overlays (#1182): about 1 in 12 men can't tell red from
 * green, so no overlay may tell good from bad by those two alone. The
 * overlays add a shape (a hatch, a dash) to the "bad" state, and the cost
 * heat map runs blue → yellow → red, which keeps its ends apart under every
 * red-green deficiency.
 *
 * Here: the heat map's ramp, and the simulation the tests (and the evidence
 * screenshots) check the colours with: Machado, Oliveira and Fernandes
 * (2009), severity 1, applied in linear RGB. Pure: no DOM.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Full deuteranopia and protanopia (Machado et al. 2009, severity 1.0), on linear RGB. */
const DEUTERANOPIA = [
  [0.367322, 0.860646, -0.227968],
  [0.280085, 0.672501, 0.047413],
  [-0.01182, 0.04294, 0.968881],
] as const;

const PROTANOPIA = [
  [0.152286, 1.052583, -0.204868],
  [0.114503, 0.786281, 0.099216],
  [-0.003882, -0.048116, 1.051998],
] as const;

/** The matrix as an SVG `feColorMatrix` `values` list (it works in linearRGB, like the matrix). */
export const DEUTERANOPIA_FE_MATRIX = DEUTERANOPIA.map((row) => `${row.join(' ')} 0 0`).concat('0 0 0 1 0').join(' ');

function toLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function toSrgb(linear: number): number {
  const c = Math.max(0, Math.min(1, linear));
  return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255);
}

function simulate(colour: Rgb, matrix: typeof DEUTERANOPIA | typeof PROTANOPIA): Rgb {
  const lin = [toLinear(colour.r), toLinear(colour.g), toLinear(colour.b)];
  const [r, g, b] = matrix.map((row) => row[0] * lin[0]! + row[1] * lin[1]! + row[2] * lin[2]!) as [number, number, number];
  return { r: toSrgb(r), g: toSrgb(g), b: toSrgb(b) };
}

export function simulateDeuteranopia(colour: Rgb): Rgb {
  return simulate(colour, DEUTERANOPIA);
}

export function simulateProtanopia(colour: Rgb): Rgb {
  return simulate(colour, PROTANOPIA);
}

/** CIE L*a*b* (D65) of an sRGB colour. */
function lab(colour: Rgb): [number, number, number] {
  const r = toLinear(colour.r);
  const g = toLinear(colour.g);
  const b = toLinear(colour.b);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** ΔE (CIE76) between two colours: about 2.3 is just noticeable, past 20 reads as clearly different. */
export function colourDifference(a: Rgb, b: Rgb): number {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** The heat map's stops: blue (cheap), yellow, red (dear). */
const HEAT_STOPS: readonly Rgb[] = [
  { r: 37, g: 99, b: 235 },
  { r: 250, g: 204, b: 21 },
  { r: 220, g: 38, b: 38 },
];

/** The heat map's colour at `ratio` (0 cheap … 1 dearest), opaque. */
export function heatRamp(ratio: number): Rgb {
  const t = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const [low, high, k] = t < 0.5 ? [HEAT_STOPS[0]!, HEAT_STOPS[1]!, t / 0.5] : [HEAT_STOPS[1]!, HEAT_STOPS[2]!, (t - 0.5) / 0.5];
  const mix = (a: number, b: number) => Math.round(a + (b - a) * k);
  return { r: mix(low.r, high.r), g: mix(low.g, high.g), b: mix(low.b, high.b) };
}

/** `heatRamp` as a CSS colour with `alpha`. */
export function heatRampCss(ratio: number, alpha: number): string {
  const { r, g, b } = heatRamp(ratio);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
