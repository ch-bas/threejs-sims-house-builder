import { formatDayOfYear, formatNumber } from '../lib/format';
import { t } from '../lib/i18n';
import { planLegendSpot } from '../lib/plan-view-fit';
import { SUN_HOURS_FULL, roundedSunHours, sunHoursColour, type RoomSunHours } from '../lib/sun-hours';
import type { Rect } from '../lib/scene-insets';
import type { RoomLayout, Vec2 } from '../lib/types';

/**
 * The sun-hours overlay on the plan (#1106): each room tinted by its
 * approximate hours of direct sun on the site's day, labelled with them, and
 * a legend that says the figures are approximate. Drawn under the furniture,
 * like the cost heatmap.
 */

const FILL_ALPHA = 0.38;
const LEGEND_BAR = { width: 120, height: 10 };
const LEGEND_HEIGHT = LEGEND_BAR.height + 38;

interface PlanTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

function tracePolygon(ctx: CanvasRenderingContext2D, ring: readonly Vec2[], layout: RoomLayout, at: PlanTransform): void {
  ring.forEach((point, index) => {
    const x = at.offsetX + (point.x + layout.width / 2) * at.scale;
    const y = at.offsetY + (point.z + layout.height / 2) * at.scale;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

/** Where each room's hours are written: centred on (x, y), in SUN_LABEL_FONT. */
function sunHoursLabels(layout: RoomLayout, rooms: readonly RoomSunHours[], at: PlanTransform): { text: string; x: number; y: number }[] {
  return rooms.map(({ room, hours }) => ({
    text: t('sun.hoursLabel', { hours: formatNumber(roundedSunHours(hours)) }),
    x: at.offsetX + (room.anchor.x + layout.width / 2) * at.scale,
    // Under the room's name, which zone labels write at the anchor.
    y: at.offsetY + (room.anchor.z + layout.height / 2) * at.scale + 16,
  }));
}

const SUN_LABEL_FONT = 'bold 12px Arial';

/** The boxes the hours' labels take on the canvas, for other labels to keep clear of (#1125). */
export function sunHoursLabelBoxes(ctx: CanvasRenderingContext2D, layout: RoomLayout, rooms: readonly RoomSunHours[], at: PlanTransform): Rect[] {
  ctx.save();
  ctx.font = SUN_LABEL_FONT;
  const boxes = sunHoursLabels(layout, rooms, at).map(({ text, x, y }) => {
    const width = ctx.measureText(text).width + 4;
    return { left: x - width / 2, top: y - 9, right: x + width / 2, bottom: y + 9 };
  });
  ctx.restore();
  return boxes;
}

/** The rooms' tints and hours. */
export function drawSunHours(ctx: CanvasRenderingContext2D, layout: RoomLayout, rooms: readonly RoomSunHours[], at: PlanTransform): void {
  ctx.save();
  for (const { room, hours } of rooms) {
    const [r, g, b] = sunHoursColour(hours);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${FILL_ALPHA})`;
    ctx.beginPath();
    tracePolygon(ctx, room.outline, layout, at);
    for (const hole of room.holes ?? []) tracePolygon(ctx, hole, layout, at);
    ctx.fill('evenodd');
  }
  ctx.font = SUN_LABEL_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const { text, x, y } of sunHoursLabels(layout, rooms, at)) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#5b3a00';
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

/** The legend's box: the scale, the day, and "approximate". */
export function drawSunHoursLegend(
  ctx: CanvasRenderingContext2D,
  day: number,
  canvas: { width: number; height: number },
  plan: Rect,
  hud: readonly Rect[]
): void {
  ctx.save();
  ctx.font = '10px Arial';
  const title = t('sun.legend', { date: formatDayOfYear(day) });
  // As wide as its title needs: some languages say "approximate" at length.
  const size = { width: Math.ceil(Math.max(LEGEND_BAR.width, ctx.measureText(title).width) + 16), height: LEGEND_HEIGHT };
  const spot = planLegendSpot(canvas, plan, hud, size);
  const x = spot.x + 8;
  const y = spot.y + 16;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  ctx.fillRect(spot.x, spot.y, size.width, size.height);
  ctx.strokeRect(spot.x, spot.y, size.width, size.height);
  const gradient = ctx.createLinearGradient(x, 0, x + LEGEND_BAR.width, 0);
  for (const stop of [0, 0.5, 1]) {
    const [r, g, b] = sunHoursColour(stop * SUN_HOURS_FULL);
    gradient.addColorStop(stop, `rgb(${r}, ${g}, ${b})`);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, LEGEND_BAR.width, LEGEND_BAR.height);
  ctx.strokeStyle = '#666';
  ctx.strokeRect(x, y, LEGEND_BAR.width, LEGEND_BAR.height);
  ctx.fillStyle = '#333';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, x, y - 5);
  ctx.fillText('0', x, y + LEGEND_BAR.height + 12);
  ctx.textAlign = 'right';
  ctx.fillText(t('sun.hoursMax', { hours: formatNumber(SUN_HOURS_FULL) }), x + LEGEND_BAR.width, y + LEGEND_BAR.height + 12);
  ctx.restore();
}
