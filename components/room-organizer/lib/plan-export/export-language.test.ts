import { createHash } from 'node:crypto';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { LANGS, setLanguage } from '../i18n';
import { buildingToDxf, layoutToDxf } from './dxf';
import { buildPrintDocument, printScaleLabel } from './print';
import { buildingToSvg, layoutToSvg } from './svg';

/**
 * Exports and the language (#1047): an English export is byte for byte what
 * it was before the exports were translated (the hashes were taken from the
 * code before the change), a language switch and back changes nothing, and
 * the DXF, being CAD, is English whatever the language.
 */
function fixture() {
  const ground = makeFloor({
    id: 'g',
    name: 'Ground floor',
    items: [
      makeItem({ id: 'chair-1', name: 'Chair', position: { x: 1, z: 1 }, rotation: Math.PI / 4, price: 120 }),
      makeItem({ id: 'chair-2', name: 'Chair', position: { x: 2, z: 1 }, price: 120 }),
      makeItem({ id: 'sofa-1', type: 'sofa', name: 'Sofa', icon: '🛋', width: 2, depth: 0.9, position: { x: -2, z: 0 }, price: 1450 }),
      makeItem({ id: 'my-sofa', type: 'sofa', name: 'Grandma’s sofa', icon: '🛋', width: 2, depth: 0.9, position: { x: -2, z: 2 } }),
      makeItem({ id: 'door-1', type: 'door', name: 'Door', icon: '🚪', width: 0.9, depth: 0.1, position: { x: 0, z: -4 }, rotation: 0 }),
      makeItem({ id: 'win-1', type: 'window', name: 'Window', icon: '🪟', width: 0.9, depth: 0.1, position: { x: 4, z: 0 }, rotation: -Math.PI / 2 }),
      makeItem({ id: 'far-1', name: 'Chair', position: { x: 30, z: 30 } }),
    ],
    interiorWalls: [{ id: 'iw-1', x1: -2, z1: -4, x2: -2, z2: 0 }],
    zones: [{ id: 'z1', name: 'Bed & Bath', color: '#3b82f6', x: -4, z: -4, w: 3, d: 2 }],
    dimensions: [{ id: 'd1', a: { x: -4, z: 3 }, b: { x: 4, z: 3 } }],
  });
  const upper = makeFloor({ id: 'u', name: 'Upper floor', items: [makeItem({ id: 'bed-1', type: 'bed', name: 'Bed', width: 1.6, depth: 2, position: { x: 1, z: 1 } })] });
  const layout = makeLayout({
    name: 'Test house',
    floors: [ground, upper],
    grounds: [{ id: 'p1', kind: 'paving', x: -4, z: 4.5, w: 3, d: 2 }],
  });
  return { layout, ground };
}

function outputs(): Record<string, string> {
  const { layout, ground } = fixture();
  return {
    svg: layoutToSvg(layout, ground, { schedule: true, openingDimensions: true, unit: 'metric' }),
    svgImperial: layoutToSvg(layout, ground, { schedule: true, unit: 'imperial' }),
    building: buildingToSvg(layout, { unit: 'metric' }),
    print: buildPrintDocument(layout, ground, { schedule: true, unit: 'metric' }, '28/11/2026'),
    printAll: buildPrintDocument(layout, ground, { allFloors: true, schedule: true, includeOutdoor: false, unit: 'metric' }, '28/11/2026'),
    printHuge: printScaleLabel({ denominator: 1000, orientation: 'portrait', paper: 'A4', fits: false }),
    dxf: layoutToDxf(layout, ground),
    dxfBuilding: buildingToDxf(layout),
  };
}

const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

// The German and Turkish dictionaries load on demand: once, up front.
beforeAll(async () => {
  await setLanguage('de');
  await setLanguage('tr');
  await setLanguage('en');
}, 30_000);

afterEach(async () => {
  await setLanguage('en');
});

describe('exports and the language (#1047)', () => {
  it('writes English exports exactly as before', () => {
    const hashes = Object.fromEntries(Object.entries(outputs()).map(([name, text]) => [name, sha(text)]));
    expect(hashes).toEqual(ENGLISH_HASHES);
  });

  it('writes the same English bytes after a switch to German and back', async () => {
    const before = outputs();
    await setLanguage('de');
    outputs();
    await setLanguage('tr');
    outputs();
    await setLanguage('en');
    expect(outputs()).toEqual(before);
  });

  it('writes the SVG and print labels in German and Turkish', async () => {
    await setLanguage('de');
    const de = outputs();
    expect(de.svg).toContain('>Objektliste</text>');
    expect(de.svg).toContain('>Stuhl</text>');
    // A player's own name is shown as it is.
    expect(de.svg).toContain('>Grandma’s sofa</text>');
    expect(de.svg).toContain('>Pflaster</text>');
    expect(de.svg).toContain('>8,00 m</text>');
    expect(de.print).toContain('<html lang="de">');
    expect(de.print).toContain('<td class="k">Maßstab</td>');
    expect(de.print).toContain('<title>Test house — Ground floor — Grundriss</title>');
    expect(de.printAll).toContain('Ground floor (1 von 2)');
    expect(de.printAll).toContain('6 Objekte (1 außerhalb der Wände weggelassen)');
    expect(de.printHuge).toBe('Nicht maßstäblich – größer als A4 bei 1:1000, passend verkleinert');
    await setLanguage('tr');
    const tr = outputs();
    expect(tr.svg).toContain('>Eşya listesi</text>');
    expect(tr.svg).toContain('>Sandalye</text>');
    expect(tr.svg).toContain('>K</text>');
    expect(tr.print).toContain('<td class="k">Ölçek</td>');
    expect(tr.print).toContain('$1.690');
    // The house and storey names stay as stored.
    expect(tr.print).toContain('<td>Test house</td>');
  });

  it('keeps the DXF English in every language', async () => {
    const ground = makeFloor({
      items: [
        makeItem({ id: 'switch', type: 'light-switch', controlsLamps: ['light'], position: { x: 0, z: -3.97 } }),
        makeItem({ id: 'light', type: 'ceiling-light', position: { x: -1, z: 1 } }),
        makeItem({ id: 'socket', type: 'power-outlet', position: { x: 2, z: -3.97 } }),
        makeItem({ id: 'stairs', type: 'stairs', name: 'Stairs', width: 1.2, depth: 2.4, height: 3, position: { x: 2, z: 1 } }),
      ],
      notes: [{ id: 'note', x: 0, z: 1, text: 'Keep clear' }],
    });
    const upper = makeFloor({ id: 'upper', balconies: [{ id: 'b1', wall: 'south', at: 0, width: 2.4, depth: 1.2 }] });
    const layout = makeLayout({
      floors: [ground, upper],
      grounds: [
        { id: 'deck', kind: 'deck', x: -8, z: -2, w: 3, d: 5, cover: 'pergola' },
        { id: 'drive', kind: 'paving', x: 5, z: -2, w: 3, d: 5, cover: 'carport' },
      ],
    });
    const floorDxf = layoutToDxf(layout, ground);
    const buildingDxf = buildingToDxf(layout);
    for (const label of ['Pergola', 'Carport', 'Balcony', 'Keep clear', 'ELECTRICAL']) {
      expect(buildingDxf).toContain(label);
    }
    for (const lang of LANGS) {
      await setLanguage(lang);
      expect(layoutToDxf(layout, ground), lang).toBe(floorDxf);
      expect(buildingToDxf(layout), lang).toBe(buildingDxf);
    }
  }, 30_000);
});

/** The English exports before they were translated. */
const ENGLISH_HASHES: Record<string, string> = {
  building: '7fd907fcfd3ecd136726a856545eb06e3e66c191bb5944745c9fc57ca46cdbaa',
  dxf: '48ff6aef22aec5c601cc3f8419abb9c3980b5aa0197195b922305278467381b9',
  dxfBuilding: '484657e4393353f5230554b0c04209882078c851dbaecc2f1b2a5b0cb2a2efec',
  print: 'c840874e1903d528660cb7d58e2e5291232a224d9135a9b67375dd8b583f8b6c',
  // #1187: at this print's 53 px/m the interior wall's dimension line steps 0.27 px further off its band.
  printAll: 'f123bcd7eed78062292e5438131bb0b268a101b9c0a0e3732d848976b1213759',
  printHuge: 'ad6df988eed277f2b5c4934c20ab02c73f13f83730a67675e99362589c69c9f0',
  svg: '53ac16ed8ea53c3d97e0c90f58290d319dcc5abcb12630ad31c07ec6c0edfa4b',
  svgImperial: 'e5ab319293637141c07765155ad1de5686cf97ccca984b6e20999885337b6154',
};
