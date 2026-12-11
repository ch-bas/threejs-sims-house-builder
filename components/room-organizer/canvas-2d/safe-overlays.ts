/**
 * Colour-blind-safe marks on the plan (#1182): a colliding item is hatched
 * as well as red, so it reads without telling red from green; a refused
 * wall move is dashed. The on-screen plan, the minimap and the blueprint
 * all draw through render.ts, so they all get them.
 */
import { heatRampCss } from '../lib/colour-vision';

/** Hatch spacing and stroke (CSS px). */
const HATCH_STEP = 6;
const HATCH_INK = 'rgba(255, 255, 255, 0.85)';
const HATCH_WIDTH = 1.5;

/** The dash of a refused wall move and of a colliding item's selection outline (CSS px). */
export const WARNING_DASH: readonly number[] = [10, 6];

/**
 * Diagonal white stripes over a `w` × `d` footprint centred on the origin
 * (the item's rotated frame), clipped to `trace`'s path when given, else to
 * the rectangle. Leaves the context as it found it.
 */
export function hatchFootprint(ctx: CanvasRenderingContext2D, w: number, d: number, trace?: () => void): void {
  if (w <= 0 || d <= 0) return;
  ctx.save();
  ctx.beginPath();
  if (trace) trace();
  else ctx.rect(-w / 2, -d / 2, w, d);
  ctx.clip();
  ctx.strokeStyle = HATCH_INK;
  ctx.lineWidth = HATCH_WIDTH;
  ctx.setLineDash([]);
  ctx.beginPath();
  const reach = w / 2 + d / 2;
  for (let offset = -reach; offset <= reach; offset += HATCH_STEP) {
    ctx.moveTo(offset - d / 2, -d / 2);
    ctx.lineTo(offset + d / 2, d / 2);
  }
  ctx.stroke();
  ctx.restore();
}

/** The heat map's tint at `ratio` (0 cheap … 1 dearest): blue → yellow → red, lighter at the cheap end. */
export function heatColor(ratio: number): string {
  return heatRampCss(ratio, ratio < 0.5 ? 0.35 : 0.45);
}

/** The heat map legend's bar, drawn as the ramp runs. */
export function heatLegendGradient(ctx: CanvasRenderingContext2D, x: number, width: number): CanvasGradient {
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  for (const stop of [0, 0.5, 1]) gradient.addColorStop(stop, heatRampCss(stop, 0.9));
  return gradient;
}
