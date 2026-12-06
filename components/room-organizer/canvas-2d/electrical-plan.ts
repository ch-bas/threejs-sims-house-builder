import { ELECTRICAL_INK, electricalPlan, legendLabel, linkedLampEnds, SYMBOL_SIZE_M, symbolShape, type ElectricalPlan, type SymbolShape } from '../lib/electrical';
import { formatNumber } from '../lib/format';
import { t } from '../lib/i18n';
import type { FloorLayout, RoomLayout, Vec2 } from '../lib/types';

/**
 * The electrical layer on the canvas plan (#1112): each fitting's symbol,
 * a dashed line from every switch to each light it controls, and a legend.
 * The marks come from `electricalPlan`, as the SVG and DXF draw them.
 */

interface PlanTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** Symbols never shrink below this on screen, CSS px. */
const MIN_SYMBOL_PX = 7;

/** One shape's strokes: a white halo first, so it reads over any floor, then the ink. */
function strokeShape(ctx: CanvasRenderingContext2D, shape: SymbolShape, at: (point: Vec2) => Vec2, unitPx: number, width: number): void {
  for (const [colour, lineWidth] of [['rgba(255,255,255,0.9)', width + 2], [ELECTRICAL_INK, width]] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (const line of shape.lines) {
      line.forEach((point, index) => {
        const p = at(point);
        if (index === 0) ctx.moveTo(p.x, p.z);
        else ctx.lineTo(p.x, p.z);
      });
    }
    for (const circle of shape.circles) {
      const c = at(circle.center);
      const r = circle.radius * unitPx;
      ctx.moveTo(c.x + r, c.z);
      ctx.arc(c.x, c.z, r, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
}

/** Draw the storey's electrical layer; returns what was drawn, for the legend. */
export function drawElectricalLayer(
  ctx: CanvasRenderingContext2D,
  layout: Pick<RoomLayout, 'width' | 'height'>,
  floor: Pick<FloorLayout, 'items'>,
  { scale, offsetX, offsetY }: PlanTransform
): ElectricalPlan {
  const plan = electricalPlan(floor, Math.max(SYMBOL_SIZE_M, MIN_SYMBOL_PX / scale));
  const at = (point: Vec2): Vec2 => ({ x: offsetX + (point.x + layout.width / 2) * scale, z: offsetY + (point.z + layout.height / 2) * scale });
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The links under the symbols.
  ctx.setLineDash([5, 4]);
  for (const link of plan.links) {
    const from = at(link.from);
    const to = at(link.to);
    ctx.strokeStyle = ELECTRICAL_INK;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(from.x, from.z);
    ctx.lineTo(to.x, to.z);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.fillStyle = ELECTRICAL_INK;
  for (const end of linkedLampEnds(plan)) {
    const p = at(end);
    ctx.beginPath();
    ctx.arc(p.x, p.z, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const symbol of plan.symbols) strokeShape(ctx, symbol.shape, at, scale, 1.5);
  ctx.restore();
  return plan;
}

const LEGEND_ROW_PX = 18;
const LEGEND_PAD_PX = 8;
const LEGEND_SAMPLE_PX = 22;
const LEGEND_FONT = '11px Arial';
const LEGEND_TITLE_FONT = 'bold 11px Arial';

/** The legend box's size for `plan`, CSS px; zero when nothing is drawn. */
export function electricalLegendSize(ctx: CanvasRenderingContext2D, plan: ElectricalPlan): { width: number; height: number } {
  if (plan.legend.length === 0) return { width: 0, height: 0 };
  ctx.save();
  ctx.font = LEGEND_FONT;
  const labels = plan.legend.map((row) => ctx.measureText(legendLabel(row.kind)).width + ctx.measureText(formatNumber(row.count)).width + 12);
  ctx.font = LEGEND_TITLE_FONT;
  const title = ctx.measureText(t('electrical.legendTitle')).width;
  ctx.restore();
  const width = LEGEND_PAD_PX * 2 + Math.max(title, LEGEND_SAMPLE_PX + 6 + Math.max(...labels));
  return { width: Math.ceil(width), height: LEGEND_PAD_PX * 2 + LEGEND_ROW_PX * (plan.legend.length + 1) };
}

/** The legend at `spot` (CSS px, `planLegendSpot`): a sample of each symbol, its name and how many. */
export function drawElectricalLegend(ctx: CanvasRenderingContext2D, plan: ElectricalPlan, spot: { x: number; y: number }, size: { width: number; height: number }): void {
  if (plan.legend.length === 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  ctx.fillRect(spot.x, spot.y, size.width, size.height);
  ctx.strokeRect(spot.x, spot.y, size.width, size.height);
  ctx.fillStyle = '#333';
  ctx.font = LEGEND_TITLE_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const left = spot.x + LEGEND_PAD_PX;
  ctx.fillText(t('electrical.legendTitle'), left, spot.y + LEGEND_PAD_PX + LEGEND_ROW_PX / 2);
  ctx.lineCap = 'round';
  plan.legend.forEach((row, index) => {
    const y = spot.y + LEGEND_PAD_PX + LEGEND_ROW_PX * (index + 1.5);
    const sample = { x: left + LEGEND_SAMPLE_PX / 2, z: y };
    if (row.kind === 'link') {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = ELECTRICAL_INK;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(left + LEGEND_SAMPLE_PX, y);
      ctx.stroke();
      ctx.restore();
    } else {
      // Wall fittings stand on a wall at the sample's top; a light is centred.
      const wallAt = row.kind === 'light' ? sample : { x: sample.x, z: y - 7 };
      const shape = symbolShape(row.kind, wallAt, 0, row.kind === 'light' ? 6 : row.kind === 'switch' ? 5 : 4);
      strokeShape(ctx, shape, (point) => point, 1, 1.25);
    }
    ctx.fillStyle = '#333';
    ctx.font = LEGEND_FONT;
    ctx.textAlign = 'left';
    ctx.fillText(legendLabel(row.kind), left + LEGEND_SAMPLE_PX + 6, y);
    ctx.textAlign = 'right';
    ctx.fillText(formatNumber(row.count), spot.x + size.width - LEGEND_PAD_PX, y);
  });
  ctx.restore();
}
