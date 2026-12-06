/**
 * The delivery route on the plan (#1109): the way a large item would be
 * carried in, drawn over the storey it crosses, its tight spots ringed amber
 * and the first pinch point marked red. On-screen only: the editor's plan
 * passes it, never the minimap, the blueprint or the exports.
 */

import type { DeliveryLeg, DeliverySpot } from '../lib/delivery-route';
import type { FloorLayout, RoomLayout } from '../lib/types';

/** What the plan draws of a delivery check. */
export interface DeliveryOverlay {
  legs: readonly DeliveryLeg[];
  tight: readonly DeliverySpot[];
  pinch: DeliverySpot | null;
}

interface PlanFrame {
  scale: number;
  offsetX: number;
  offsetY: number;
}

const ROUTE_INK = '#1565c0';
const ROUTE_CASING = 'rgba(255, 255, 255, 0.9)';
const TIGHT_INK = '#f9a825';
const PINCH_INK = '#d32f2f';

export function drawDeliveryRoute(
  ctx: CanvasRenderingContext2D,
  layout: Pick<RoomLayout, 'width' | 'height'>,
  floor: Pick<FloorLayout, 'id'>,
  overlay: DeliveryOverlay,
  frame: PlanFrame
): void {
  const toX = (x: number): number => frame.offsetX + (x + layout.width / 2) * frame.scale;
  const toY = (z: number): number => frame.offsetY + (z + layout.height / 2) * frame.scale;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const leg of overlay.legs) {
    if (leg.floorId !== floor.id || leg.points.length < 2) continue;
    const trace = (): void => {
      ctx.beginPath();
      leg.points.forEach(([x, z], i) => (i === 0 ? ctx.moveTo(toX(x), toY(z)) : ctx.lineTo(toX(x), toY(z))));
    };
    // A white casing under a dashed line: readable over any floor colour.
    trace();
    ctx.setLineDash([]);
    ctx.strokeStyle = ROUTE_CASING;
    ctx.lineWidth = 6;
    ctx.stroke();
    trace();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = ROUTE_INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    // Where the leg starts (the front door, or the top of the stairs) and its arrow at the end.
    const [sx, sz] = leg.points[0]!;
    dot(ctx, toX(sx), toY(sz), 5, ROUTE_INK);
    const [ax, az] = leg.points[leg.points.length - 2]!;
    const [bx, bz] = leg.points[leg.points.length - 1]!;
    arrowHead(ctx, toX(ax), toY(az), toX(bx), toY(bz));
  }
  for (const spot of overlay.tight) {
    if (spot.floorId !== floor.id) continue;
    ring(ctx, toX(spot.x), toY(spot.z), 10, TIGHT_INK);
  }
  const pinch = overlay.pinch;
  if (pinch && pinch.floorId === floor.id) {
    const x = toX(pinch.x);
    const y = toY(pinch.z);
    dot(ctx, x, y, 12, PINCH_INK);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 5);
    ctx.lineTo(x + 5, y + 5);
    ctx.moveTo(x + 5, y - 5);
    ctx.lineTo(x - 5, y + 5);
    ctx.stroke();
  }
  ctx.restore();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = ROUTE_CASING;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, ink: string): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.strokeStyle = ROUTE_CASING;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function arrowHead(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number): void {
  const angle = Math.atan2(by - ay, bx - ax);
  const size = 10;
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - size * Math.cos(angle - 0.45), by - size * Math.sin(angle - 0.45));
  ctx.lineTo(bx - size * Math.cos(angle + 0.45), by - size * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fillStyle = ROUTE_INK;
  ctx.fill();
  ctx.strokeStyle = ROUTE_CASING;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
