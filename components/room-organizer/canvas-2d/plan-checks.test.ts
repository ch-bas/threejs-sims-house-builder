import { describe, expect, it } from 'vitest';
import * as overlayDrawers from '../hooks/plan-overlays-chunk';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { accessReport } from '../lib/access-check';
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
