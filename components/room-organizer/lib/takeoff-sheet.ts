/**
 * The materials estimate as people read it (#1105): line labels in the shown
 * language, quantities in the shown unit, the CSV (metric, like the DXF) and
 * the printed sheet. Loaded with the estimate panel, never at start-up.
 */

import { CURRENCY_SYMBOL } from './constants';
import { areaInUnit, areaUnitSymbol, formatArea, formatDate, formatMetres, formatMoney, formatUnitMoney, lengthUnitSymbol, localiseDecimal, parseLength, type LengthUnit } from './format';
import { escapeHtml } from './html-escape';
import { getLanguage, type Lang } from './i18n';
import { t } from './i18n';
import { floorLabel, shownHouseName } from './i18n/names';
import { downloadTextFile, exportFileName } from './plan-export/download';
import { printWhenLoaded } from './plan-export/print-popup';
import { sheetDocument } from './plan-export/sheet-html';
import { houseTakeoff, LOOSE_WALLS, type Takeoff, type TakeoffLine } from './takeoff';
import { MATERIAL_UNIT, type TakeoffMaterial, type TakeoffUnit } from './takeoff-rates';
import type { RoomLayout } from './types';

/** Metres per foot: rates per m or m² shown per ft or sq ft. */
const METRES_PER_FOOT = 0.3048;

export function materialLabel(material: TakeoffMaterial): string {
  switch (material) {
    case 'paint':
      return t('takeoff.materialPaint');
    case 'wallTiles':
      return t('takeoff.materialWallTiles');
    case 'wallpaper':
      return t('takeoff.materialWallpaper');
    case 'floorTiles':
      return t('takeoff.materialFloorTiles');
    case 'woodFloor':
      return t('takeoff.materialWoodFloor');
    case 'carpet':
      return t('takeoff.materialCarpet');
    case 'concrete':
      return t('takeoff.materialConcrete');
    case 'plainFloor':
      return t('takeoff.materialPlainFloor');
    case 'skirting':
      return t('takeoff.materialSkirting');
  }
}

/**
 * A fallback label clear of the names typed on its storey: an unnamed second
 * room beside a zone the player called "Room 2" is "Room 2 (2)". The typed
 * name wins, as it does among zone names.
 */
function clearOfTypedNames(label: string, typed: readonly string[] | undefined): string {
  if (!typed?.includes(label)) return label;
  let count = 2;
  while (typed.includes(`${label} (${count})`)) count++;
  return `${label} (${count})`;
}

/** The room a line is for: the zone's name as typed, else "Room 2", "Whole floor", "Other walls" or "Outside walls". */
export function lineRoomLabel(line: Pick<TakeoffLine, 'roomNumber' | 'zoneName' | 'typedNames' | 'wholeFloor'>): string {
  if (line.roomNumber === 0) return clearOfTypedNames(t('takeoff.outsideWalls'), line.typedNames);
  if (line.roomNumber === LOOSE_WALLS) return clearOfTypedNames(t('takeoff.otherWalls'), line.typedNames);
  if (line.zoneName !== null) return line.zoneName;
  return clearOfTypedNames(line.wholeFloor ? t('takeoff.wholeFloor') : t('takeoff.roomNumber', { number: line.roomNumber }), line.typedNames);
}

/**
 * A typed rate or price, read as the shown language writes numbers: "12,5"
 * in German, "1.250,5", "1 250,5" in French, "1,250" in English,
 * full-width digits in Chinese and Japanese (the number reading of
 * `parseLength`). A currency symbol is allowed; letters, units and anything
 * else make it no number (null).
 */
export function parseRate(text: string, lang: Lang = getLanguage()): number | null {
  const bare = text.split(CURRENCY_SYMBOL).join('').trim();
  if (bare === '' || /[\p{L}'"′″]/u.test(bare)) return null;
  return parseLength(bare, 'metric', lang);
}

/** "L", "m²" / "sq ft", "m" / "ft": what a quantity or a unit price is counted in, shown. */
export function unitSymbol(unit: TakeoffUnit, lengthUnit: LengthUnit): string {
  switch (unit) {
    case 'L':
      return 'L';
    case 'm2':
      return areaUnitSymbol(lengthUnit);
    case 'm':
      return lengthUnitSymbol(lengthUnit);
  }
}

/** A measured or bought amount in the shown unit: "35.2 m²", "14.5 L", "23.1 m". */
export function formatQuantity(value: number, unit: TakeoffUnit, lengthUnit: LengthUnit): string {
  switch (unit) {
    case 'L':
      return t('takeoff.litres', { amount: localiseDecimal(value.toFixed(1)) });
    case 'm2':
      return formatArea(value, lengthUnit);
    case 'm':
      return formatMetres(value, 1, lengthUnit);
  }
}

/** How many of the shown unit one stored unit is: a price per m² is ×1/10.76 per sq ft. */
function shownPerStored(unit: TakeoffUnit, lengthUnit: LengthUnit): number {
  if (lengthUnit === 'metric' || unit === 'L') return 1;
  return unit === 'm2' ? areaInUnit(1, lengthUnit) : 1 / METRES_PER_FOOT;
}

/** A stored unit price (per L, m², m) as the number shown for the shown unit. */
export function priceInUnit(price: number, material: TakeoffMaterial, lengthUnit: LengthUnit): number {
  return price / shownPerStored(MATERIAL_UNIT[material], lengthUnit);
}

/** A unit price typed in the shown unit, as stored (per L, m², m). */
export function priceFromUnit(price: number, material: TakeoffMaterial, lengthUnit: LengthUnit): number {
  return price * shownPerStored(MATERIAL_UNIT[material], lengthUnit);
}

/** Paint coverage (m² per litre) in the shown unit, and back. */
export function coverageInUnit(coverage: number, lengthUnit: LengthUnit): number {
  return coverage * areaInUnit(1, lengthUnit);
}
export function coverageFromUnit(coverage: number, lengthUnit: LengthUnit): number {
  return coverage / areaInUnit(1, lengthUnit);
}

// --- CSV ---------------------------------------------------------------------

const CSV_BOM = '﻿';

function csvField(value: string): string {
  // Formula injection: a zone named "=HYPERLINK(…)" stays text (#430).
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const round2 = (value: number): number => Math.round(value * 100) / 100 || 0;

/** English column names and metric units, like the inventory and the DXF. */
const CSV_MATERIAL: Readonly<Record<TakeoffMaterial, string>> = {
  paint: 'Paint',
  wallTiles: 'Wall tiles',
  wallpaper: 'Wallpaper',
  floorTiles: 'Floor tiles',
  woodFloor: 'Wood flooring',
  carpet: 'Carpet',
  concrete: 'Concrete',
  plainFloor: 'Plain flooring',
  skirting: 'Skirting board',
};

const CSV_SURFACE: Readonly<Record<TakeoffLine['surface'], string>> = {
  floor: 'Floor',
  walls: 'Walls',
  skirting: 'Skirting',
  outside: 'Outside walls',
};

const CSV_UNIT: Readonly<Record<TakeoffUnit, string>> = { L: 'L', m2: 'm2', m: 'm' };

/** The estimate as CSV: one row per line, metric, a total row, and the word "estimate" in it. */
export function takeoffCsv(layout: RoomLayout, takeoff: Takeoff = houseTakeoff(layout)): string {
  const rows: string[] = [
    ['Floor', 'Room', 'Surface', 'Material', 'Measured', 'Measured unit', 'Quantity', 'Unit', 'Unit price', 'Cost'].join(','),
  ];
  for (const line of takeoff.lines) {
    const floor = layout.floors[line.floorIndex];
    // The CSV's own labels stay English; they keep clear of typed names too.
    const fallback = line.roomNumber === 0 ? 'Outside walls' : line.roomNumber === LOOSE_WALLS ? 'Other walls' : line.wholeFloor ? 'Whole floor' : `Room ${line.roomNumber}`;
    const room = line.roomNumber > 0 && line.roomNumber !== LOOSE_WALLS && line.zoneName !== null ? line.zoneName : clearOfTypedNames(fallback, line.typedNames);
    const measuredUnit = line.surface === 'skirting' ? 'm' : 'm2';
    rows.push(
      [
        csvField(floor?.name ?? ''),
        csvField(room),
        CSV_SURFACE[line.surface],
        CSV_MATERIAL[line.material],
        String(round2(line.measured)),
        measuredUnit,
        String(round2(line.quantity)),
        CSV_UNIT[line.unit],
        String(line.unitPrice),
        String(line.cost),
      ].join(',')
    );
  }
  rows.push(['Total (estimate)', '', '', '', '', '', '', '', '', String(takeoff.total)].join(','));
  return CSV_BOM + rows.join('\r\n') + '\r\n';
}

export function downloadTakeoffCsv(layout: RoomLayout): void {
  downloadTextFile(exportFileName(layout.name, 'csv', 'estimate'), 'text/csv;charset=utf-8', takeoffCsv(layout));
}

// --- The printed sheet ---------------------------------------------------------

/** The estimate as a printable HTML document, in the shown language and unit. */
export function takeoffSheetHtml(layout: RoomLayout, lengthUnit: LengthUnit, date: string = formatDate(new Date())): string {
  const takeoff = houseTakeoff(layout);
  const house = shownHouseName(layout.name, layout.commission, layout.challenge);
  const title = t('takeoff.sheetTitle', { house });
  const several = layout.floors.length > 1;
  const head = `<tr><th>${escapeHtml(t('takeoff.colRoom'))}</th><th>${escapeHtml(t('takeoff.colMaterial'))}</th><th class="n">${escapeHtml(
    t('takeoff.colMeasured')
  )}</th><th class="n">${escapeHtml(t('takeoff.colToBuy'))}</th><th class="n">${escapeHtml(t('takeoff.colUnitPrice'))}</th><th class="n">${escapeHtml(
    t('takeoff.colCost')
  )}</th></tr>`;
  const sections = layout.floors.map((floor, floorIndex) => {
    const lines = takeoff.lines.filter((line) => line.floorIndex === floorIndex);
    if (lines.length === 0) return '';
    const rows = lines
      .map((line) => {
        const measuredUnit: TakeoffUnit = line.surface === 'skirting' ? 'm' : 'm2';
        const unitPrice = `${formatUnitMoney(Math.round(priceInUnit(line.unitPrice, line.material, lengthUnit) * 100) / 100)} / ${unitSymbol(line.unit, lengthUnit)}`;
        return `<tr><td>${escapeHtml(lineRoomLabel(line))}</td><td>${escapeHtml(materialLabel(line.material))}</td><td class="n">${escapeHtml(
          formatQuantity(line.measured, measuredUnit, lengthUnit)
        )}</td><td class="n">${escapeHtml(formatQuantity(line.quantity, line.unit, lengthUnit))}</td><td class="n">${escapeHtml(unitPrice)}</td><td class="n">${escapeHtml(
          formatMoney(line.cost)
        )}</td></tr>`;
      })
      .join('');
    return `${several ? `<h2>${escapeHtml(floorLabel(floor))}</h2>` : ''}<table><colgroup><col style="width:22%" /><col style="width:20%" /><col /><col /><col /><col /></colgroup><thead>${head}</thead><tbody>${rows}</tbody></table>`;
  });
  const rates = takeoff.rates;
  const summary = t('takeoff.ratesSummary', {
    coverage: formatArea(rates.coverage, lengthUnit),
    coats: rates.coats,
    waste: localiseDecimal(String(rates.waste)),
  });
  const body = `<h1>${escapeHtml(title)}</h1>
    <p><strong>${escapeHtml(t('takeoff.estimateNote'))}</strong></p>
    <p class="note">${escapeHtml(summary)} ${escapeHtml(t('takeoff.printedOn', { date }))}</p>
    ${sections.join('\n')}
    <table><tbody><tr class="total"><td>${escapeHtml(t('takeoff.total'))}</td><td class="n">${escapeHtml(formatMoney(takeoff.total))}</td></tr></tbody></table>`;
  return sheetDocument({ title, body });
}

/** Write the sheet into a popup opened inside the click, and print it. */
export function writeTakeoffSheet(printWindow: Window, layout: RoomLayout, lengthUnit: LengthUnit): void {
  printWindow.document.write(takeoffSheetHtml(layout, lengthUnit));
  printWindow.document.close();
  printWhenLoaded(printWindow);
}
