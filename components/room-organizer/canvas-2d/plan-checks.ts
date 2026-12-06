import { formatMetres, getDisplayUnit, type LengthUnit } from '../lib/format';
import { storeyKitchens, type KitchenCheck } from '../lib/kitchen-triangle';
import type { AccessMark, AccessReporter } from '../lib/access-check';
import type { AccessRuleSetId } from '../lib/access-rules';
import type { Rect } from '../lib/scene-insets';
import type { RoomLayout, Vec2 } from '../lib/types';

/**
 * The plan checks on the editor's plan (#1107, #1108): on screen only,
 * never in a print, an export or a thumbnail. Warnings are washed amber, as
 * a blocked door swing is (#917): soft, never the collision red. The kitchen
 * work triangle shows wherever a kitchen has its sink, hob and fridge
 * (unless switched off); the access check's marks only while it is on. A
 * plan mid-gesture (a drag, a wall moving) passes none: the checks read the
 * committed house.
 */
export interface PlanChecksOverlay {
  access: boolean;
  ruleSet: AccessRuleSetId;
  /** The kitchen work triangle shows (the panel can switch it off). */
  triangle: boolean;
  /** The finding last tapped in the panel: drawn stronger. */
  focus: string | null;
  /** The access check, once loaded (`lib/access-check` loads on first use): no marks until then. */
  report: AccessReporter | null;
}

/** The swing warning's amber (`SWING_BLOCKED_FILL`), and an ink dark enough to read on white. */
const WARN_FILL = 'rgba(245, 158, 11, 0.3)';
const WARN_STROKE = 'rgba(217, 119, 6, 0.9)';
const WARN_INK = '#92400e';
/** A triangle inside every guideline, and a found route: a calm teal. */
const OK_STROKE = 'rgba(13, 148, 136, 0.85)';
const OK_INK = '#115e59';
const ROUTE_STROKE = 'rgba(13, 148, 136, 0.55)';
const HALO = 'rgba(255, 255, 255, 0.92)';

interface View {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** The visible canvas, in the same pixels: a label stepped clear of a tag stays on it (#1162). */
  area?: Rect;
}

type ToCanvas = (point: Vec2) => { x: number; y: number };

/** How far a kitchen label steps sideways off its line, and how many steps each way it may take, to get clear of a room tag (#1162). */
const LABEL_STEP_PX = 8;
const LABEL_STEPS = 5;
/** Half a label's height, with its halo: the checks write in bold 11 px. */
const LABEL_HALF_HEIGHT = 8;

/**
 * Where a label of half size `half` centred on (x, y) keeps clear of every
 * box (#1162): there when it is clear, else stepped along `normal` (a unit
 * vector, across the line it measures), one way then the other, nearest
 * first; a step never takes it off `area`, the visible canvas. Where it was
 * asked for when no step is clear.
 */
export function clearLabelSpot(
  x: number,
  y: number,
  half: { w: number; h: number },
  normal: { x: number; y: number },
  boxes: readonly Rect[],
  area: Rect | null = null
): { x: number; y: number } {
  const onArea = (cx: number, cy: number): boolean => !area || (cx - half.w >= area.left && cx + half.w <= area.right && cy - half.h >= area.top && cy + half.h <= area.bottom);
  const clear = (cx: number, cy: number): boolean =>
    !boxes.some((box) => cx - half.w < box.right && cx + half.w > box.left && cy - half.h < box.bottom && cy + half.h > box.top);
  for (let step = 0; step <= LABEL_STEPS; step++) {
    for (const side of step === 0 ? [0] : [1, -1]) {
      const cx = x + normal.x * side * step * LABEL_STEP_PX;
      const cy = y + normal.y * side * step * LABEL_STEP_PX;
      if ((step === 0 || onArea(cx, cy)) && clear(cx, cy)) return { x: cx, y: cy };
    }
  }
  return { x, y };
}

/** A label on a line from a to b, at its middle or stepped off it clear of `boxes`; its own box joins them. */
function lineLabel(ctx: CanvasRenderingContext2D, text: string, a: { x: number; y: number }, b: { x: number; y: number }, ink: string, boxes: Rect[], area: Rect | null): void {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const normal = length > 0 ? { x: -(b.y - a.y) / length, y: (b.x - a.x) / length } : { x: 0, y: 1 };
  const half = { w: ctx.measureText(text).width / 2 + 2, h: LABEL_HALF_HEIGHT };
  const spot = clearLabelSpot((a.x + b.x) / 2, (a.y + b.y) / 2, half, normal, boxes, area);
  boxes.push({ left: spot.x - half.w, top: spot.y - half.h, right: spot.x + half.w, bottom: spot.y + half.h });
  haloText(ctx, text, spot.x, spot.y, ink);
}

function haloText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, ink: string): void {
  ctx.lineWidth = 3;
  ctx.strokeStyle = HALO;
  ctx.fillStyle = ink;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

export function drawPlanChecks(
  ctx: CanvasRenderingContext2D,
  layout: RoomLayout,
  floorIndex: number,
  overlay: PlanChecksOverlay,
  view: View,
  unit: LengthUnit = getDisplayUnit(),
  /** The room tags already on the plan: the kitchen's labels keep clear of them (#1162). */
  keepClear: readonly Rect[] = []
): void {
  const at: ToCanvas = (point) => ({ x: view.offsetX + (point.x + layout.width / 2) * view.scale, y: view.offsetY + (point.z + layout.height / 2) * view.scale });
  ctx.save();
  ctx.font = 'bold 11px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const boxes = [...keepClear];
  if (overlay.triangle) for (const kitchen of storeyKitchens(layout, floorIndex)) drawKitchen(ctx, kitchen, at, unit, boxes, view.area ?? null);
  if (overlay.access && overlay.report) drawAccess(ctx, layout, floorIndex, overlay, at, view.scale, unit);
  ctx.restore();
}

function drawKitchen(ctx: CanvasRenderingContext2D, kitchen: KitchenCheck, at: ToCanvas, unit: LengthUnit, boxes: Rect[], area: Rect | null): void {
  for (const aisle of kitchen.aisles) {
    if (aisle.verdict === 'ok') continue;
    const a = at(aisle.a);
    const b = at(aisle.b);
    ctx.strokeStyle = WARN_STROKE;
    ctx.lineWidth = aisle.verdict === 'narrow' ? 3 : 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    lineLabel(ctx, formatMetres(aisle.width, undefined, unit), a, b, WARN_INK, boxes, area);
  }
  for (const clash of kitchen.clashes) {
    const p = at(clash.at);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = WARN_FILL;
    ctx.fill();
    ctx.strokeStyle = WARN_STROKE;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const triangle = kitchen.triangle;
  if (!triangle) return;
  const corners = [triangle.points.sink, triangle.points.hob, triangle.points.fridge].map(at);
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = triangle.totalVerdict === 'ok' ? 'rgba(13, 148, 136, 0.08)' : WARN_FILL;
  ctx.fill();
  for (const leg of triangle.legs) {
    const a = at(triangle.points[leg.from]);
    const b = at(triangle.points[leg.to]);
    const ok = leg.verdict === 'ok';
    ctx.strokeStyle = ok ? OK_STROKE : WARN_STROKE;
    ctx.lineWidth = ok ? 1.5 : 2.5;
    ctx.setLineDash(ok ? [6, 4] : []);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    lineLabel(ctx, formatMetres(leg.length, undefined, unit), a, b, ok ? OK_INK : WARN_INK, boxes, area);
  }
  for (const p of corners) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = OK_STROKE;
    ctx.stroke();
  }
}

function drawAccess(
  ctx: CanvasRenderingContext2D,
  layout: RoomLayout,
  floorIndex: number,
  overlay: PlanChecksOverlay,
  at: ToCanvas,
  scale: number,
  unit: LengthUnit
): void {
  const report = overlay.report!(layout, floorIndex, overlay.ruleSet);
  for (const route of report.routes) {
    if (route.points.length < 2) continue;
    ctx.strokeStyle = ROUTE_STROKE;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.setLineDash([2, 5]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    route.points.forEach((point, i) => {
      const p = at(point);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';
  }
  for (const finding of report.findings) {
    if (!finding.mark) continue;
    const focused = finding.id === overlay.focus;
    // Within a grid cell of the rule the width is an estimate: "≈".
    const approx = (finding.kind === 'corridor' || finding.kind === 'turning') && finding.approx;
    const label = finding.kind === 'door' || finding.kind === 'corridor' || finding.kind === 'turning' ? `${approx ? '≈ ' : ''}${formatMetres(finding.width, undefined, unit)}` : null;
    drawMark(ctx, finding.mark, at, scale, focused, label);
  }
}

function drawMark(ctx: CanvasRenderingContext2D, mark: AccessMark, at: ToCanvas, scale: number, focused: boolean, label: string | null): void {
  ctx.strokeStyle = WARN_STROKE;
  ctx.fillStyle = WARN_FILL;
  if (mark.kind === 'span') {
    const a = at(mark.a);
    const b = at(mark.b);
    ctx.lineWidth = focused ? 7 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.lineCap = 'butt';
    if (label) haloText(ctx, label, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12, WARN_INK);
    return;
  }
  const p = at(mark);
  if (mark.kind === 'point') {
    ctx.beginPath();
    ctx.arc(p.x, p.y, focused ? 12 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = focused ? 3 : 2;
    ctx.stroke();
    return;
  }
  // The free circle there is, washed, inside the circle the rule asks for, dashed.
  ctx.beginPath();
  ctx.arc(p.x, p.y, Math.max(2, mark.r * scale), 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = focused ? 3 : 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, (mark.need / 2) * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (label) haloText(ctx, label, p.x, p.y, WARN_INK);
}
