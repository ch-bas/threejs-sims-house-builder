import { COVER_POST, balconyRails, coverPosts, coveredGrounds, shownBalconies } from '../extensions';
import { shownGrounds } from '../grounds';
import { escapeHtml } from '../html-escape';
import { t } from '../i18n';
import { planFloorIndex } from '../street';
import type { FloorLayout, GroundCover, RoomLayout } from '../types';

/**
 * Exterior extensions in the vector exports (#1117), drawn as the plan draws
 * them (canvas-2d/extensions-plan.ts): on the ground floor's sheet a cover's
 * outline, posts and name (a carport's roof crossed); on an upper storey's
 * its balconies, slab and railing. The SVG names them in the language shown;
 * the DXF, like the rest of it, in English.
 */

/** The English names the DXF writes. */
const DXF_NAMES: Readonly<Record<GroundCover | 'balcony', string>> = { pergola: 'Pergola', carport: 'Carport', balcony: 'Balcony' };

/** A cover's or a balcony's name in the language shown. */
export function extensionName(kind: GroundCover | 'balcony'): string {
  switch (kind) {
    case 'pergola':
      return t('extensions.pergola');
    case 'carport':
      return t('extensions.carport');
    default:
      return t('extensions.balcony');
  }
}

function fmt(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return (Object.is(rounded, -0) ? 0 : rounded).toString();
}

/** The SVG for `floor`'s extensions; `px`/`py` map world metres to the sheet, `scale` px a metre. */
export function svgExtensions(layout: RoomLayout, floor: FloorLayout, px: (x: number) => string, py: (z: number) => string, scale: number, labelColour: string): string {
  const index = planFloorIndex(layout.floors, floor);
  const parts: string[] = [];
  if (index === 0) {
    for (const ground of coveredGrounds(shownGrounds(layout))) {
      const x0 = Number(px(ground.x));
      const y0 = Number(py(ground.z));
      const w = ground.w * scale;
      const h = ground.d * scale;
      const carport = ground.cover === 'carport';
      const colour = carport ? '#5d6268' : '#7a5634';
      parts.push(`<g class="cover" data-cover="${ground.cover}">`);
      parts.push(`<rect x="${fmt(x0)}" y="${fmt(y0)}" width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="${colour}" stroke-width="1"${carport ? ' stroke-dasharray="6 4"' : ''}/>`);
      if (carport) parts.push(`<path d="M ${fmt(x0)} ${fmt(y0)} L ${fmt(x0 + w)} ${fmt(y0 + h)} M ${fmt(x0 + w)} ${fmt(y0)} L ${fmt(x0)} ${fmt(y0 + h)}" stroke="${colour}" stroke-width="0.75" fill="none"/>`);
      const size = COVER_POST * scale;
      for (const post of coverPosts(ground)) {
        parts.push(`<rect x="${fmt(Number(px(post.x)) - size / 2)}" y="${fmt(Number(py(post.z)) - size / 2)}" width="${fmt(size)}" height="${fmt(size)}" fill="#3f3a33"/>`);
      }
      // Under the surface's own name, which sits at its centre.
      parts.push(`<text x="${fmt(x0 + w / 2)}" y="${fmt(y0 + h / 2 + 12)}" font-size="10" text-anchor="middle" dominant-baseline="middle" fill="${labelColour}">${escapeHtml(extensionName(ground.cover!))}</text>`);
      parts.push('</g>');
    }
  }
  for (const { rect, frame } of shownBalconies(layout, index)) {
    const x0 = Number(px(rect.x0));
    const y0 = Number(py(rect.z0));
    const w = (rect.x1 - rect.x0) * scale;
    const h = (rect.z1 - rect.z0) * scale;
    const rails = balconyRails(rect, frame)
      .map((run) => `M ${px(run.x1)} ${py(run.z1)} L ${px(run.x2)} ${py(run.z2)}`)
      .join(' ');
    parts.push(
      `<g class="balcony"><rect x="${fmt(x0)}" y="${fmt(y0)}" width="${fmt(w)}" height="${fmt(h)}" fill="#e7e3db" stroke="#8c8579" stroke-width="0.5"/>` +
        `<path d="${rails}" stroke="#2f3337" stroke-width="2" fill="none"/>` +
        `<text x="${fmt(x0 + w / 2)}" y="${fmt(y0 + h / 2)}" font-size="10" text-anchor="middle" dominant-baseline="middle" fill="${labelColour}">${escapeHtml(extensionName('balcony'))}</text></g>`
    );
  }
  return parts.join('\n');
}

type CadPoint = readonly [number, number];

/** The railing's line in from the slab's edge (m). */
const RAIL_INSET = 0.05;

/** What the DXF writer offers that this draws with. */
export interface DxfExtensionSink {
  polyline(layer: 'GROUNDS' | 'WALLS', points: readonly CadPoint[], closed: boolean): void;
  text(layer: 'GROUNDS' | 'LABELS', at: CadPoint, height: number, value: string, align: 'centre'): void;
}

/**
 * `floor`'s extensions into a DXF: a cover's outline, posts and name on
 * GROUNDS with its surface; a balcony's slab outline and railing on WALLS
 * (part of the building's outline), its name on LABELS.
 */
export function dxfExtensions(doc: DxfExtensionSink, layout: RoomLayout, floor: FloorLayout, cad: (x: number, z: number) => CadPoint, textHeight: number): void {
  const index = planFloorIndex(layout.floors, floor);
  const square = (x0: number, z0: number, x1: number, z1: number): CadPoint[] => [cad(x0, z0), cad(x1, z0), cad(x1, z1), cad(x0, z1)];
  if (index === 0) {
    for (const ground of coveredGrounds(shownGrounds(layout))) {
      const half = COVER_POST / 2;
      for (const post of coverPosts(ground)) doc.polyline('GROUNDS', square(post.x - half, post.z - half, post.x + half, post.z + half), true);
      if (ground.cover === 'carport') {
        doc.polyline('GROUNDS', [cad(ground.x, ground.z), cad(ground.x + ground.w, ground.z + ground.d)], false);
        doc.polyline('GROUNDS', [cad(ground.x + ground.w, ground.z), cad(ground.x, ground.z + ground.d)], false);
      }
      doc.text('GROUNDS', cad(ground.x + ground.w / 2, ground.z + ground.d / 2 + textHeight * 1.5), textHeight, DXF_NAMES[ground.cover!], 'centre');
    }
  }
  for (const { rect, frame } of shownBalconies(layout, index)) {
    doc.polyline('WALLS', square(rect.x0, rect.z0, rect.x1, rect.z1), true);
    // The railing just inside the slab's edge, as it stands in 3D.
    const inset = { x0: rect.x0 + RAIL_INSET, x1: rect.x1 - RAIL_INSET, z0: rect.z0 + RAIL_INSET, z1: rect.z1 - RAIL_INSET };
    for (const run of balconyRails(inset, frame)) doc.polyline('WALLS', [cad(run.x1, run.z1), cad(run.x2, run.z2)], false);
    doc.text('LABELS', cad((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2), textHeight, DXF_NAMES.balcony, 'centre');
  }
}
