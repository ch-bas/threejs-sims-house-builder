import { COVER_POST, balconyRails, shownBalconies, standingCovers } from '../lib/extensions';
import { planFloorIndex } from '../lib/street';
import type { FloorLayout, RoomLayout } from '../lib/types';

/**
 * Exterior extensions on the 2D plan (#1117): the on-screen plan, the
 * minimap and the blueprint, all through `render2DTopDown`. On the ground
 * floor's plan, a pergola's rafters or a carport's roof (outline and cross,
 * as a plan marks a roof seen from above) over its surface, and its posts;
 * on an upper storey's, its balconies: the slab out from the wall and the
 * railing round its three open sides. Painted over the surfaces, under the
 * furniture; a balcony's slab goes behind what is painted (the wall's
 * outline stays on top), as the surfaces do.
 */

interface PlanTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

const POST_COLOR = '#3f3a33';
const PERGOLA_COLOR = '#7a5634';
const CARPORT_COLOR = '#5d6268';
const SLAB_FILL = '#e7e3db';
const RAIL_COLOR = '#2f3337';
/** A pergola's rafters, as in 3D (m). */
const RAFTER_SPACING = 0.4;

export function drawExtensions(ctx: CanvasRenderingContext2D, layout: RoomLayout, floor: FloorLayout, t: PlanTransform): void {
  const index = planFloorIndex(layout.floors, floor);
  const px = (x: number) => t.offsetX + (x + layout.width / 2) * t.scale;
  const py = (z: number) => t.offsetY + (z + layout.height / 2) * t.scale;
  ctx.save();
  if (index === 0) {
    for (const cover of standingCovers(layout)) {
      const x0 = px(cover.x);
      const y0 = py(cover.z);
      const w = cover.w * t.scale;
      const h = cover.d * t.scale;
      ctx.lineWidth = 1;
      if (cover.cover === 'carport') {
        ctx.strokeStyle = CARPORT_COLOR;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + w, y0 + h);
        ctx.moveTo(x0 + w, y0);
        ctx.lineTo(x0, y0 + h);
        ctx.globalAlpha = 0.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = PERGOLA_COLOR;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        // Across the shorter way, as the 3D rafters run; only where they're far enough apart to read.
        if (RAFTER_SPACING * t.scale >= 4) {
          const acrossX = cover.w <= cover.d;
          const length = acrossX ? cover.d : cover.w;
          const count = Math.max(2, Math.round(length / RAFTER_SPACING) + 1);
          for (let i = 0; i < count; i++) {
            const along = (length * i) / (count - 1);
            if (acrossX) {
              ctx.moveTo(x0, y0 + along * t.scale);
              ctx.lineTo(x0 + w, y0 + along * t.scale);
            } else {
              ctx.moveTo(x0 + along * t.scale, y0);
              ctx.lineTo(x0 + along * t.scale, y0 + h);
            }
          }
        }
        ctx.rect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const size = Math.max(2, COVER_POST * t.scale);
      ctx.fillStyle = POST_COLOR;
      for (const post of cover.posts) ctx.fillRect(px(post.x) - size / 2, py(post.z) - size / 2, size, size);
    }
  }
  const balconies = shownBalconies(layout, index);
  if (balconies.length > 0) {
    // The slabs behind the wall's outline, so the house's edge reads unbroken.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = SLAB_FILL;
    for (const { rect } of balconies) ctx.fillRect(px(rect.x0), py(rect.z0), (rect.x1 - rect.x0) * t.scale, (rect.z1 - rect.z0) * t.scale);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = RAIL_COLOR;
    ctx.lineWidth = Math.max(1.5, 0.05 * t.scale);
    ctx.beginPath();
    for (const { rect, frame } of balconies) {
      for (const run of balconyRails(rect, frame)) {
        ctx.moveTo(px(run.x1), py(run.z1));
        ctx.lineTo(px(run.x2), py(run.z2));
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}
