import { drawElectricalLayer, drawElectricalLegend, electricalLegendSize } from '../canvas-2d/electrical-plan';
import { ensureFloorPlanImageDecoded, render2DTopDown } from '../canvas-2d/render';
import { furnitureSpend } from './budget';
import { CATEGORIES, CURRENCY_SYMBOL } from './constants';
import { hasElectricalPlan } from './electrical';
import { floorKeepOut } from './floor-keep-out';
import { buildingArea } from './footprint';
import { formatAmount, formatArea, formatMetres, formatSize, getDisplayUnit, localiseDecimal } from './format';
import { footprintArea, hasCollisions, itemCountByCategory } from './geometry';
import { escapeHtml } from './html-escape';
import { COARSE_POINTER_QUERY } from './hud-layout';
import { getLanguage, htmlLang as languageTag, t } from './i18n';
import { categoryLabel, floorLabel, itemLabel, shownHouseName } from './i18n/names';
import { onLotRun } from './item-run';
import { planContentBounds, type PlanBounds } from './plan-export/plan-geometry';
import { abandonPrintPopup, openPrintPopup, printWhenLoaded } from './plan-export/print-popup';
import { distanceOutsideWalls, pinOutsideWalls } from './plan-export/print-scale';
import { storeyIndexOf, storeyPlan, withStoreyPlan, withoutHeldImage } from './storey-plans';
import { storeyHeight } from './storeys';
import { entrancePlanOutline, planFloorIndex, type EntranceBuilding } from './street';
import { zoneStats } from './zones';
import type { FloorLayout, FurnitureItem, PinnedDimension, RoomLayout } from './types';

/** The box the blueprint image is fitted into, in canvas px. */
const PAGE_WIDTH = 1200;
const PAGE_HEIGHT = 900;
/** Canvas margin around the plan content: room dimensions and item labels. */
const BLUEPRINT_PADDING = 60;
/**
 * Backing pixels per canvas px (#619). The sheet is laid out in canvas px and
 * printed about 190 mm wide, so this is what sets the print's resolution:
 * 1200 px at 3× is about 480 dpi, where 1× was about 160.
 */
export const BLUEPRINT_PIXEL_RATIO = 3;
/** On a touch-first or small device: about 320 dpi, for under half the memory. */
const BLUEPRINT_LIGHT_PIXEL_RATIO = 2;

/** The print's pixel ratio on this device; `deviceMemory` is in GB, where the browser tells. */
export function blueprintPixelRatio(device: { coarsePointer: boolean; deviceMemory?: number | undefined }): number {
  const smallMemory = device.deviceMemory !== undefined && device.deviceMemory <= 4;
  return device.coarsePointer || smallMemory ? BLUEPRINT_LIGHT_PIXEL_RATIO : BLUEPRINT_PIXEL_RATIO;
}

function currentPixelRatio(): number {
  return blueprintPixelRatio({
    coarsePointer: typeof window.matchMedia === 'function' && window.matchMedia(COARSE_POINTER_QUERY).matches,
    deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
}

/**
 * The blueprint canvas for a plan whose content spans `bounds` (#377): the
 * content's aspect fitted into the PAGE_WIDTH × PAGE_HEIGHT box with
 * `BLUEPRINT_PADDING` on every side. Sizing from the content rather than the
 * room is what keeps a tree past the walls on the sheet — the old fixed
 * 1200 × 900 canvas fitted the room and cut everything beyond about 0.6 m.
 */
export function blueprintCanvasSize(bounds: PlanBounds): { width: number; height: number } {
  const contentWidth = bounds.maxX - bounds.minX;
  const contentHeight = bounds.maxZ - bounds.minZ;
  const scale = Math.min(
    (PAGE_WIDTH - BLUEPRINT_PADDING * 2) / contentWidth,
    (PAGE_HEIGHT - BLUEPRINT_PADDING * 2) / contentHeight
  );
  return {
    width: Math.round(contentWidth * scale + BLUEPRINT_PADDING * 2),
    height: Math.round(contentHeight * scale + BLUEPRINT_PADDING * 2),
  };
}

/**
 * How small the house may get to make room for outdoor items: drawn at
 * least this share of its room-only size. Past that the furthest items are
 * left off and listed instead, so one tree 40 m out can't shrink the house
 * to a thumbnail with overlapping labels.
 */
const MIN_ROOM_SHARE = 0.5;

/**
 * Garden surfaces (#924) widen the sheet only this far, the house's own size
 * past each wall, as on the on-screen plan: they can't be left off like an
 * item, so a big patio would otherwise cost every outdoor item its place.
 */
function groundsCap(layout: Pick<RoomLayout, 'width' | 'height'>): PlanBounds {
  return { minX: -layout.width, minZ: -layout.height, maxX: layout.width, maxZ: layout.height };
}

function fitScale(bounds: PlanBounds): number {
  return Math.min(
    (PAGE_WIDTH - BLUEPRINT_PADDING * 2) / (bounds.maxX - bounds.minX),
    (PAGE_HEIGHT - BLUEPRINT_PADDING * 2) / (bounds.maxZ - bounds.minZ)
  );
}

/** The floor without its pinned dimensions (#921): what a run's own extent is measured on. */
function withoutPins(floor: FloorLayout): FloorLayout {
  const { dimensions: _pins, ...rest } = floor;
  return rest;
}

export interface BlueprintPlan {
  /** The floor as drawn: without `omitted`. */
  floor: FloorLayout;
  /** Items outside the walls too far out to draw, furthest first, with their distance (m). */
  omitted: Array<{ item: FurnitureItem; distance: number }>;
}

/**
 * The floor the blueprint draws (#377): every item, unless the outdoor ones
 * would shrink the house below `MIN_ROOM_SHARE` of its room-only size; then
 * the furthest items outside the walls are left off, one at a time, until
 * the house is readable again. Leaving all of them off is the print route's
 * `printedFloor(…, false)`, which always fits.
 */
export function blueprintPlan(layout: RoomLayout, floor: FloorLayout): BlueprintPlan {
  const room: PlanBounds = { minX: -layout.width / 2, minZ: -layout.height / 2, maxX: layout.width / 2, maxZ: layout.height / 2 };
  // Runs out on the lot (#915) are drawn whole, as on the on-screen plan:
  // a fenced lot may take the house below the share, never off the sheet.
  const lotRuns = floor.items.filter((item) => onLotRun(layout, item));
  const runs = lotRuns.length > 0 ? fitScale(planContentBounds(layout, { ...withoutPins(floor), items: lotRuns }, groundsCap(layout))) : Infinity;
  const minScale = Math.min(fitScale(room) * MIN_ROOM_SHARE, runs);
  // Pins out to the garden (#921) are dropped by the same rule, furthest first, but not listed.
  type Outside = { item: FurnitureItem; pin?: undefined; distance: number } | { item?: undefined; pin: PinnedDimension; distance: number };
  const outside: Outside[] = [
    ...floor.items.filter((item) => !onLotRun(layout, item)).map((item) => ({ item, distance: distanceOutsideWalls(layout, item) })),
    ...(floor.dimensions ?? []).map((pin) => ({ pin, distance: pinOutsideWalls(layout, pin) })),
  ]
    .filter(({ distance }) => distance > 0)
    .sort((a, b) => b.distance - a.distance);
  let drawn = floor;
  let dropped = 0;
  while (dropped < outside.length && fitScale(planContentBounds(layout, drawn, groundsCap(layout))) < minScale) {
    const gone = outside.slice(0, ++dropped);
    const items = new Set(gone.flatMap(({ item }) => (item ? [item] : [])));
    const pins = new Set(gone.flatMap(({ pin }) => (pin ? [pin] : [])));
    const { dimensions: _all, ...rest } = floor;
    const dimensions = floor.dimensions?.filter((pin) => !pins.has(pin)) ?? [];
    drawn = { ...rest, items: floor.items.filter((item) => !items.has(item)), ...(dimensions.length > 0 ? { dimensions } : {}) };
  }
  const omitted = outside.slice(0, dropped).flatMap(({ item, distance }) => (item ? [{ item, distance }] : []));
  return { floor: drawn, omitted };
}

/**
 * The storey's floor area in m²: the footprint, less any cut corner (#727),
 * less the recessed entrance's porch, which is outside (#285).
 */
export function floorArea(layout: EntranceBuilding, floorIndex: number): number {
  const recess = entrancePlanOutline(layout, floorIndex);
  const porch = recess ? (recess.x1 - recess.x0) * (recess.backZ - recess.frontZ) : 0;
  return buildingArea(layout) - porch;
}

/**
 * Open a print-ready blueprint of the active floor in a new tab. The new
 * window writes a small HTML document with the rendered top-down image,
 * the building stats, and a category legend, and prints it once it has
 * loaded. The data URL embeds the floor plan so the popup can be saved /
 * shared without extra round-trips.
 */
export async function openBlueprintPrintWindow(layout: RoomLayout, floor: FloorLayout): Promise<void> {
  // Open the popup first, synchronously inside the click: browsers only
  // allow window.open() during the user gesture, and the decode below yields.
  const printWindow = openPrintPopup('blueprint');
  if (printWindow) await writeBlueprint(printWindow, layout, floor);
}

/**
 * Draw the blueprint into a popup the caller opened inside the click, which
 * can then load this module first (#589), and print it once loaded.
 */
export async function writeBlueprint(printWindow: Window, layout: RoomLayout, floor: FloorLayout): Promise<void> {
  try {
    const html = await blueprintHtml(layout, floor);
    printWindow.document.write(html);
    printWindow.document.close();
    printWhenLoaded(printWindow);
  } catch (error) {
    // Never leave a blank tab behind (#619).
    console.error('Blueprint failed', error);
    abandonPrintPopup(printWindow, t('storage.blueprintFailed'));
  }
}

/**
 * The plan as a PNG data URL at `pixelRatio`, or null when the browser can't
 * manage a canvas that big: it hands back an empty URL, or throws (#619).
 */
function planImage(draw: (canvas: HTMLCanvasElement, pixelRatio: number) => void, size: { width: number; height: number }, pixelRatio: number): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = size.width * pixelRatio;
  canvas.height = size.height * pixelRatio;
  try {
    draw(canvas, pixelRatio);
    const url = canvas.toDataURL('image/png');
    return url.startsWith('data:image/png') ? url : null;
  } catch {
    return null;
  } finally {
    // Tens of MB of backing store: free it before the popup decodes the image.
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** The print sheet of one floor. Throws when the plan can't be drawn even at 1×. */
async function blueprintHtml(building: RoomLayout, floor: FloorLayout): Promise<string> {
  // Each storey prints its own image (#936). An underlay (#920) is a
  // tracing guide, not part of the sheet: the walls drawn over it are. A
  // plan that is the drawing still prints.
  const index = storeyIndexOf(building, floor);
  const layout = storeyPlan(building, index).floorPlanMode === 'underlay' ? withStoreyPlan(building, index, withoutHeldImage) : building;
  // The tracing image is painted from a lazily-warmed decoded-image cache;
  // in 3D view with the minimap off nothing has rendered the plan yet, so
  // the first printout captured only the floor colour (#288).
  const image = storeyPlan(layout, index).floorPlanImage;
  if (image) await ensureFloorPlanImageDecoded(image);

  // Fit the plan content, outdoor items included (#377), as the SVG and
  // print-to-scale routes already do (#287).
  const plan = blueprintPlan(layout, floor);
  const bounds = planContentBounds(layout, plan.floor, groundsCap(layout));
  const size = blueprintCanvasSize(bounds);
  const floorIndex = planFloorIndex(layout.floors, floor);
  const keepOut = floorKeepOut(layout, floorIndex);
  // Lengths and areas in the unit the editor shows (#725).
  const unit = getDisplayUnit();

  const draw = (canvas: HTMLCanvasElement, pixelRatio: number): void =>
    render2DTopDown({
      canvas,
      layout,
      floor: plan.floor,
      selectedItemId: null,
      showMeasurements: true,
      // Coverage on by default: the blueprint is the natural artifact for
      // planning Wi-Fi and camera placement, and hardcoding this off hid the
      // signal rings AND the camera FOV wedges from the printout (#134).
      showWiFiSignals: true,
      // The electrical layer (#1112) whenever the storey has a fitting: the exports carry it too.
      showElectrical: hasElectricalPlan(plan.floor),
      // Its drawers aren't in the renderer (they load on first use in the editor): the blueprint brings its own.
      overlayDrawers: { drawElectricalLayer, drawElectricalLegend, electricalLegendSize },
      fitBounds: bounds,
      padding: BLUEPRINT_PADDING,
      pixelRatio,
      unit,
      hasCollision: (item) =>
        hasCollisions(item, floor.items, layout.width, layout.height, { keepOut, interiorWalls: floor.interiorWalls, storeyHeight: storeyHeight(floor) }),
    });
  const dataUrl = planImage(draw, size, currentPixelRatio()) ?? planImage(draw, size, 1);
  if (!dataUrl) throw new Error('The blueprint canvas is unavailable');

  // English keeps the browser's grouping it always had; German and Turkish group as the editor does (#1047).
  const amount = (value: number): string => (getLanguage() === 'en' ? value.toLocaleString() : formatAmount(value));
  const stats = {
    items: floor.items.length,
    area: formatArea(floorArea(layout, floorIndex), unit),
    footprint: formatArea(footprintArea(floor.items), unit),
    // The porch door is structure, as in the header (#693).
    cost: `${CURRENCY_SYMBOL}${amount(furnitureSpend({ floors: [floor] }))}`,
  };
  const counts = itemCountByCategory(floor.items);
  const legend = CATEGORIES.filter((category) => counts.has(category.key))
    .map(
      (category) =>
        `<li><span>${category.icon}</span> ${escapeHtml(t('exports.categoryCount', { category: categoryLabel(category.key), count: counts.get(category.key) ?? 0 }))}</li>`
    )
    .join('');
  // Per-room cost and area from the floor's zones (#155) — the printout is
  // where "what does the bedroom cost" gets asked.
  const zoneKeepOut = floorKeepOut(layout, floorIndex);
  const zonesHtml = (floor.zones ?? [])
    .map((zone) => {
      const zs = zoneStats(zone, floor.items, zoneKeepOut);
      const line = t('exports.zoneLine', { zone: zone.name, count: zs.itemCount, cost: `${CURRENCY_SYMBOL}${amount(zs.cost)}`, area: formatArea(zs.area, unit) });
      return `<li>${escapeHtml(line)}</li>`;
    })
    .join('');

  // Far items the plan leaves off are still listed, so the sheet never
  // counts an item it doesn't account for.
  const omittedHtml = plan.omitted
    .map(({ item, distance }) => `<li>${escapeHtml(t('exports.outsideTheWalls', { icon: item.icon, item: itemLabel(item), distance: formatMetres(distance, 1, unit) }))}</li>`)
    .join('');

  return renderBlueprintHtml({
    title: `${shownHouseName(layout.name, layout.commission, layout.challenge, layout.cozy)} — ${floorLabel(floor)}`,
    subtitle: t('exports.blueprintSubtitle', {
      size: unit === 'imperial' ? formatSize(layout.width, layout.height, undefined, unit) : `${localiseDecimal(String(layout.width))} m × ${localiseDecimal(String(layout.height))} m`,
      count: stats.items,
      cost: stats.cost,
    }),
    imageUrl: dataUrl,
    imageSize: size,
    legendHtml: legend,
    zonesHtml,
    omittedHtml,
    stats,
  });
}

interface BlueprintHtmlInput {
  title: string;
  subtitle: string;
  imageUrl: string;
  /** The image's layout size in CSS px; its backing pixels are a multiple of it. */
  imageSize: { width: number; height: number };
  legendHtml: string;
  /** One `<li>` per zone, or '' when the floor has none. */
  zonesHtml: string;
  /** One `<li>` per item too far outside the walls to draw, or ''. */
  omittedHtml: string;
  stats: { items: number; area: string; footprint: string; cost: string };
}

/** The document's language outside English (#1047); an English sheet stays as it was. */
function htmlLang(): string {
  const lang = getLanguage();
  return lang === 'en' ? '' : ` lang="${languageTag(lang)}"`;
}

function renderBlueprintHtml({ title, subtitle, imageUrl, imageSize, legendHtml, zonesHtml, omittedHtml, stats }: BlueprintHtmlInput): string {
  return `<!doctype html>
<html${htmlLang()}>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(t('exports.blueprintTitle', { title }))}</title>
    <style>
      :root { color-scheme: light; }
      body { margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1a1a1a; }
      header { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 16px; }
      h1 { margin: 0; font-size: 1.6rem; }
      p.subtitle { margin: 4px 0 0; color: #555; font-size: 0.95rem; }
      .plan { display: block; max-width: 100%; height: auto; border: 1px solid #ccc; }
      .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; font-size: 0.85rem; }
      .meta ul { margin: 8px 0 0; padding-left: 1.1rem; }
      .meta li { margin: 2px 0; }
      footer { margin-top: 24px; font-size: 0.7rem; color: #888; text-align: right; }
      @media print { body { padding: 8px; } }
    </style>
  </head>
  <body>
    <header>
      <div>
        <h1>${escapeHtml(title)}</h1>
        <p class="subtitle">${escapeHtml(subtitle)}</p>
      </div>
    </header>
    <img class="plan" src="${imageUrl}" width="${imageSize.width}" height="${imageSize.height}" alt="${escapeHtml(t('exports.planImage'))}" />
    <div class="meta">
      <section>
        <strong>${escapeHtml(t('exports.statistics'))}</strong>
        <ul>
          <li>${escapeHtml(t('exports.statItems', { count: stats.items }))}</li>
          <li>${escapeHtml(t('exports.statFloorArea', { area: stats.area }))}</li>
          <li>${escapeHtml(t('exports.statFootprint', { area: stats.footprint }))}</li>
          <li>${escapeHtml(t('exports.statCost', { cost: stats.cost }))}</li>
        </ul>
      </section>
      <section>
        <strong>${escapeHtml(t('exports.byCategory'))}</strong>
        <ul>${legendHtml || '<li>—</li>'}</ul>
      </section>
      ${zonesHtml ? `<section><strong>${escapeHtml(t('exports.byZone'))}</strong><ul>${zonesHtml}</ul></section>` : ''}
      ${omittedHtml ? `<section><strong>${escapeHtml(t('exports.offThePlan'))}</strong><ul>${omittedHtml}</ul></section>` : ''}
    </div>
    <footer>Generated by Three.js Sims-like House Builder</footer>
  </body>
</html>`;
}
