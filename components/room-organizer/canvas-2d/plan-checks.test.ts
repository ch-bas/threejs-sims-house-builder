import { describe, expect, it } from 'vitest';
import * as overlayDrawers from '../hooks/plan-overlays-chunk';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { accessReport } from '../lib/access-check';
import { clearLabelSpot } from './plan-checks';
import { render2DTopDown, type Render2DOptions } from './render';
import type { FurnitureItem } from '../lib/types';

/** A 2D context that records the text it is asked to fill, and ignores everything else. */
function recordingCanvas(width: number, height: number): { canvas: HTMLCanvasElement; texts: string[] } {
  const texts: string[] = [];
  const helper = { width: 0, addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'fillText') return (text: string) => texts.push(text);
      return () => helper;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  const canvas = { width, height, clientWidth: width, clientHeight: height, getContext: () => ctx };
  return { canvas: canvas as unknown as HTMLCanvasElement, texts };
}

const unit = (id: string, type: string, x: number, z: number, width: number, depth: number, rotation = 0): FurnitureItem =>
  makeItem({ id, type, name: type, category: 'kitchen', width, depth, height: 0.9, position: { x, z }, rotation });

// A one-wall kitchen: sink to fridge 3.3 m, hob to fridge 0.8 m.
const layout = makeLayout({
  width: 5,
  height: 5,
  floors: [
    makeFloor({
      items: [
        unit('sink', 'kitchen-sink', 1.5, -2.2, 0.9, 0.6),
        unit('hob', 'stove', -1, -2.175, 0.7, 0.65),
        unit('fridge', 'fridge', -1.8, -2.15, 0.7, 0.7),
        makeItem({ id: 'door', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: 2.5 }, rotation: 0 }),
      ],
    }),
  ],
});

function paint(extra: Partial<Render2DOptions>): string[] {
  const { canvas, texts } = recordingCanvas(800, 600);
  render2DTopDown({ canvas, layout, floor: layout.floors[0]!, selectedItemId: null, showMeasurements: false, showWiFiSignals: false, hasCollision: () => false, unit: 'metric', overlayDrawers, ...extra });
  return texts;
}

describe('plan checks on the plan (#1107, #1108)', () => {
  it('writes the triangle’s leg lengths on the editor’s plan only', () => {
    const editor = paint({ planChecks: { access: false, ruleSet: 'simple', triangle: true, focus: null, report: accessReport } });
    expect(editor).toEqual(expect.arrayContaining(['2.5 m', '0.8 m', '3.3 m']));
    // Prints, exports and thumbnails pass no plan checks.
    expect(paint({})).not.toContain('3.3 m');
    expect(paint({ planChecks: { access: false, ruleSet: 'simple', triangle: true, focus: null, report: accessReport }, thumbnail: true })).not.toContain('3.3 m');
    // Switched off in the panel.
    expect(paint({ planChecks: { access: false, ruleSet: 'simple', triangle: false, focus: null, report: accessReport } })).not.toContain('3.3 m');
  });

  it('marks a narrow door only while the access check is on', () => {
    const off = paint({ planChecks: { access: false, ruleSet: 'iso', triangle: true, focus: null, report: accessReport } });
    // Switched on before the check's module has loaded: nothing yet.
    expect(paint({ planChecks: { access: true, ruleSet: 'iso', triangle: true, focus: null, report: null } })).not.toContain('0.75 m');
    const on = paint({ planChecks: { access: true, ruleSet: 'iso', triangle: true, focus: null, report: accessReport } });
    expect(off).not.toContain('0.75 m');
    expect(on).toContain('0.75 m');
  });
});

/** Like recordingCanvas, with where each text is filled and a width of 6 px a character. */
function placingCanvas(width: number, height: number): { canvas: HTMLCanvasElement; fills: Array<{ text: string; x: number; y: number }> } {
  const fills: Array<{ text: string; x: number; y: number }> = [];
  const helper = { width: 0, addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'fillText') return (text: string, x: number, y: number) => fills.push({ text, x, y });
      if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
      return () => helper;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  const canvas = { width, height, clientWidth: width, clientHeight: height, getContext: () => ctx };
  return { canvas: canvas as unknown as HTMLCanvasElement, fills };
}

describe('kitchen labels keep clear of room tags (#1162)', () => {
  // A kitchen zone along the units: its name and area are written along its top edge, where the legs run.
  const zone = { id: 'k', name: 'Kitchen', color: '#fde68a', x: -2.5, z: -2.1, w: 5, d: 2 };
  const kitchen = { ...layout, floors: [{ ...layout.floors[0]!, zones: [zone] }] };
  type Box = { left: number; right: number; top: number; bottom: number };
  const box = (fill: { text: string; x: number; y: number }, half: number): Box => ({
    left: fill.x - fill.text.length * 3 - 2,
    right: fill.x + fill.text.length * 3 + 2,
    top: fill.y - half,
    bottom: fill.y + half,
  });
  const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  it('steps a leg label off its line when it would land on the room’s name or area', () => {
    const { canvas, fills } = placingCanvas(800, 600);
    const planChecks = { access: false, ruleSet: 'simple', triangle: true, focus: null, report: accessReport } as const;
    render2DTopDown({ canvas, layout: kitchen, floor: kitchen.floors[0]!, selectedItemId: null, showMeasurements: true, showWiFiSignals: false, hasCollision: () => false, unit: 'metric', overlayDrawers, planChecks });
    const tags = fills.filter((fill) => fill.text === 'Kitchen' || fill.text.endsWith('m²'));
    const legs = fills.filter((fill) => ['2.5 m', '0.8 m', '3.3 m'].includes(fill.text));
    expect(tags).toHaveLength(2);
    expect(legs).toHaveLength(3);
    for (const leg of legs) for (const tag of tags) expect(overlaps(box(leg, 8), box(tag, 7))).toBe(false);
  });

  it('finds the nearest clear spot across the line, or keeps the middle', () => {
    const wall = [{ left: -10, right: 10, top: -10, bottom: 10 }];
    expect(clearLabelSpot(50, 50, { w: 5, h: 5 }, { x: 0, y: 1 }, wall)).toEqual({ x: 50, y: 50 });
    expect(clearLabelSpot(0, 0, { w: 5, h: 5 }, { x: 0, y: 1 }, wall)).toEqual({ x: 0, y: 16 });
    expect(clearLabelSpot(0, 20, { w: 5, h: 5 }, { x: 0, y: -1 }, wall)).toEqual({ x: 0, y: 20 });
    expect(clearLabelSpot(0, 0, { w: 5, h: 5 }, { x: 0, y: 1 }, [{ left: -10, right: 10, top: -100, bottom: 100 }])).toEqual({ x: 0, y: 0 });
  });

  it('never steps a label off the canvas', () => {
    const tag = [{ left: -10, right: 10, top: 0, bottom: 10 }];
    const canvas = { left: -100, right: 100, top: 0, bottom: 100 };
    // Stepping up would leave the canvas: it steps down instead, past the tag.
    expect(clearLabelSpot(0, 5, { w: 5, h: 5 }, { x: 0, y: -1 }, tag, canvas)).toEqual({ x: 0, y: 21 });
    expect(clearLabelSpot(0, 5, { w: 5, h: 5 }, { x: 0, y: -1 }, tag)).toEqual({ x: 0, y: -11 });
  });

  it('keeps the kitchen’s own labels clear of each other', () => {
    // A fridge beside the hob on a wide plan: two legs' middles land 0.35 m apart, about 20 px.
    const wide = makeLayout({
      width: 8,
      height: 8,
      floors: [
        makeFloor({
          items: [
            unit('sink', 'kitchen-sink', 1.5, -3.7, 0.9, 0.6),
            unit('hob', 'stove', -1, -3.675, 0.7, 0.65),
            unit('fridge', 'fridge', -1.7, -3.65, 0.7, 0.7),
            makeItem({ id: 'door', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: 4 }, rotation: 0 }),
          ],
        }),
      ],
    });
    const { canvas, fills } = placingCanvas(800, 600);
    const planChecks = { access: false, ruleSet: 'simple', triangle: true, focus: null, report: accessReport } as const;
    render2DTopDown({ canvas, layout: wide, floor: wide.floors[0]!, selectedItemId: null, showMeasurements: false, showWiFiSignals: false, hasCollision: () => false, unit: 'metric', overlayDrawers, planChecks });
    const legs = fills.filter((fill) => / m$/.test(fill.text) && !fill.text.includes('×'));
    expect(legs).toHaveLength(3);
    for (const [i, a] of legs.entries()) for (const b of legs.slice(i + 1)) expect(overlaps(box(a, 8), box(b, 8))).toBe(false);
  });
});
