/**
 * Paper cut-outs (#1126): every chosen item's footprint, labelled and drawn
 * at the scale and on the paper the print-to-scale options give the plan,
 * to cut out and move about on the printed plan (or to size tape on the
 * floor). The outline is `itemWorldCorners` of the item at the origin,
 * unturned; a piece too wide for the page is turned a quarter, one too big
 * either way is named instead.
 */

import { formatMetres, formatSize, localiseDecimal, type LengthUnit } from '../format';
import { escapeHtml } from '../html-escape';
import { t } from '../i18n';
import { itemLabel, shownHouseName } from '../i18n/names';
import { listAnd } from '../message-lists';
import { isWallMounted } from '../opening-snap';
import { ENTRANCE_DOOR_ID } from '../street';
import { itemWorldCorners } from './plan-geometry';
import { printableArea, printScaleLabel, type PrintScale } from './print-scale';
import { sheetDocument } from './sheet-html';
import type { FurnitureItem, RoomLayout } from '../types';

/** Space between two pieces, in mm. */
const GAP_MM = 4;
/** A label's largest and smallest letter height, in mm. */
const MAX_TEXT_MM = 3;
const MIN_TEXT_MM = 1.2;
/** What the first page's heading takes beyond the plan's title block, in mm. */
const HEADER_SLACK_MM = 10;
/** Average glyph width as a share of its height, to fit a label across a piece. */
const GLYPH_WIDTH = 0.55;

/** Items worth cutting out: furniture, not doors, windows or cameras on a wall, nor the porch door. */
export function cutoutItems(items: readonly FurnitureItem[]): FurnitureItem[] {
  return items.filter((item) => item.id !== ENTRANCE_DOOR_ID && !isWallMounted(item.type) && item.width > 0 && item.depth > 0);
}

/** One piece on a page, in mm from the page's top-left. */
export interface PlacedPiece {
  item: FurnitureItem;
  x: number;
  y: number;
  /** On paper, after any quarter turn. */
  width: number;
  height: number;
  turned: boolean;
  /** The outline on paper, in mm, relative to the piece's top-left. */
  outline: Array<{ x: number; y: number }>;
}

export interface CutoutPages {
  pages: PlacedPiece[][];
  /** Items larger than the page either way at this scale. */
  tooBig: FurnitureItem[];
  /** The usable page, in mm. */
  page: { width: number; height: number };
}

/** The item's outline on paper, in mm, top-left at (0, 0): its corners at the origin, unturned. */
function paperOutline(item: FurnitureItem, mmPerMetre: number, turned: boolean): Array<{ x: number; y: number }> {
  const corners = itemWorldCorners({ ...item, position: { x: 0, z: 0 }, rotation: 0 });
  const xs = corners.map((corner) => corner.x);
  const zs = corners.map((corner) => corner.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  return corners.map((corner) =>
    turned
      ? { x: (maxZ - corner.z) * mmPerMetre, y: (corner.x - minX) * mmPerMetre }
      : { x: (corner.x - minX) * mmPerMetre, y: (corner.z - minZ) * mmPerMetre }
  );
}

/**
 * Lay the pieces out in rows, tallest first, page after page. `page` is the
 * usable area in mm; a piece is turned a quarter only when it fits no other way.
 */
export function layoutCutouts(items: readonly FurnitureItem[], denominator: number, page: { width: number; height: number }): CutoutPages {
  const mmPerMetre = 1000 / denominator;
  const tooBig: FurnitureItem[] = [];
  const pieces: Array<Omit<PlacedPiece, 'x' | 'y'>> = [];
  for (const item of items) {
    const width = item.width * mmPerMetre;
    const height = item.depth * mmPerMetre;
    if (width <= page.width && height <= page.height) {
      pieces.push({ item, width, height, turned: false, outline: paperOutline(item, mmPerMetre, false) });
    } else if (height <= page.width && width <= page.height) {
      pieces.push({ item, width: height, height: width, turned: true, outline: paperOutline(item, mmPerMetre, true) });
    } else {
      tooBig.push(item);
    }
  }
  pieces.sort((a, b) => b.height - a.height || b.width - a.width);
  const pages: PlacedPiece[][] = [];
  let current: PlacedPiece[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  for (const piece of pieces) {
    if (x > 0 && x + piece.width > page.width) {
      x = 0;
      y += rowHeight + GAP_MM;
      rowHeight = 0;
    }
    if (y > 0 && y + piece.height > page.height) {
      pages.push(current);
      current = [];
      x = 0;
      y = 0;
      rowHeight = 0;
    }
    current.push({ ...piece, x, y });
    x += piece.width + GAP_MM;
    rowHeight = Math.max(rowHeight, piece.height);
  }
  if (current.length > 0) pages.push(current);
  return { pages, tooBig, page };
}

/** A label's letter height that fits `text` across `width` mm and two lines into `height` mm. */
function textSize(text: string, width: number, height: number): number {
  const across = (width * 0.9) / Math.max(1, text.length * GLYPH_WIDTH);
  return Math.max(MIN_TEXT_MM, Math.min(MAX_TEXT_MM, across, height / 2.6));
}

function round(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** A colour safe to write in an attribute: a #hex, or the default grey. */
function safeColour(colour: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(colour) ? colour : '#999999';
}

function pieceSvg(piece: PlacedPiece, unit: LengthUnit): string {
  const points = piece.outline.map((point) => `${round(piece.x + point.x)},${round(piece.y + point.y)}`).join(' ');
  const name = itemLabel(piece.item);
  const size = formatSize(piece.item.width, piece.item.depth, undefined, unit);
  const nameSize = textSize(name, piece.width, piece.height);
  const sizeSize = Math.min(nameSize * 0.8, textSize(size, piece.width, piece.height));
  // The size line only where it fits across the piece and under the name.
  const withSize = size.length * GLYPH_WIDTH * sizeSize <= piece.width * 0.95 && piece.height >= (nameSize + sizeSize) * 1.3;
  const cx = piece.x + piece.width / 2;
  const cy = piece.y + piece.height / 2;
  const nameY = withSize ? cy - sizeSize * 0.2 : cy + nameSize * 0.35;
  return `<g>
        <polygon points="${points}" fill="${safeColour(piece.item.color)}" fill-opacity="0.18" stroke="#222" stroke-width="0.3" stroke-dasharray="1.5 1" />
        <text x="${round(cx)}" y="${round(nameY)}" font-size="${round(nameSize)}" text-anchor="middle" fill="#111">${escapeHtml(name)}</text>${
          withSize
            ? `
        <text x="${round(cx)}" y="${round(cy + sizeSize * 1.1)}" font-size="${round(sizeSize)}" text-anchor="middle" fill="#444">${escapeHtml(size)}</text>`
            : ''
        }
      </g>`;
}

/** Feet in a metre's place on the check bar in imperial: 5 ft is about 1.5 m. */
const CHECK_FEET = 5;
const METRES_PER_FOOT = 0.3048;

/** The scale check: a bar of `metres` (1 m, or 5 ft) at `denominator`, on paper. */
function checkBar(metres: number, denominator: number): string {
  const length = (metres * 1000) / denominator;
  return `<svg width="${round(length + 2)}mm" height="4mm" viewBox="-1 0 ${round(length + 2)} 4" aria-hidden="true"><path d="M0 0.5v3M${round(length)} 0.5v3M0 2h${round(length)}" stroke="#111" stroke-width="0.3" fill="none" /></svg>`;
}

/** A length on paper in the shown unit: "20 mm", or "0.79 in". */
function paperLength(mm: number, unit: LengthUnit): string {
  return unit === 'imperial' ? `${localiseDecimal((mm / 25.4).toFixed(2))} in` : `${localiseDecimal(round(mm))} mm`;
}

/**
 * The cut-out sheets as a printable document, at the scale and on the paper
 * the plan prints on. `shrink` is the plan's own (`shrinkFactor`, 1 when it
 * fits): a plan too big for the paper prints shrunk, and the pieces shrink
 * with it so they still match it.
 */
export function cutoutsDocument(layout: RoomLayout, items: readonly FurnitureItem[], scale: PrintScale, unit: LengthUnit, shrink = 1): string {
  const printable = printableArea(scale.paper, scale.orientation);
  // The heading takes a little more than the plan's title block on the first page.
  const area = { width: printable.width, height: printable.height - HEADER_SLACK_MM };
  const denominator = scale.denominator / Math.min(1, Math.max(shrink, 1e-3));
  const { pages, tooBig } = layoutCutouts(cutoutItems(items), denominator, area);
  const house = shownHouseName(layout.name, layout.commission, layout.challenge);
  const title = t('takeoff.cutoutsTitle', { house });
  const barMetres = unit === 'imperial' ? CHECK_FEET * METRES_PER_FOOT : 1;
  const shownScale = `1:${Math.round(denominator)}`;
  const header = `<h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(printScaleLabel(scale))}</p>
      <p>${escapeHtml(t('takeoff.cutoutsIntro'))}</p>
      ${denominator === scale.denominator ? '' : `<p><strong>${escapeHtml(t('takeoff.cutoutsShrunk', { scale: shownScale }))}</strong></p>`}
      <p class="check">${checkBar(barMetres, denominator)} ${escapeHtml(
        t('takeoff.cutoutsCheck', { real: formatMetres(barMetres, 0, unit), scale: shownScale, length: paperLength((barMetres * 1000) / denominator, unit) })
      )}</p>
      ${tooBig.length > 0 ? `<p><strong>${escapeHtml(t('takeoff.cutoutsTooBig', { names: listAnd(tooBig.map((item) => itemLabel(item))) }))}</strong></p>` : ''}`;
  const sheets = pages.map((pieces, index) => {
    const used = Math.max(...pieces.map((piece) => piece.y + piece.height));
    const height = Math.min(area.height, used + 1);
    return `<section class="sheet">${index === 0 ? header : ''}
      <svg class="pieces" width="${round(area.width)}mm" height="${round(height)}mm" viewBox="0 0 ${round(area.width)} ${round(height)}" font-family="-apple-system, 'Segoe UI', Roboto, sans-serif">
      ${pieces.map((piece) => pieceSvg(piece, unit)).join('\n      ')}
      </svg>
    </section>`;
  });
  const body = sheets.length > 0 ? sheets.join('\n') : `<section class="sheet">${header}</section>`;
  return sheetDocument({
    title,
    body,
    paper: scale.paper,
    orientation: scale.orientation,
    css: '.sheet + .sheet { break-before: page; } svg.pieces { display: block; } .check { display: flex; align-items: center; gap: 2mm; }',
  });
}
