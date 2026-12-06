// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { writeBlueprint } from './blueprint';
import { electricalPlan, legendLabel } from './electrical';
import type { Render2DOptions } from '../canvas-2d/render';

/** The text the blueprint's plan fills, through the real renderer on a recording 2D context (jsdom has no canvas). */
const texts: string[] = [];

vi.mock('../canvas-2d/render', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../canvas-2d/render')>();
  const helper = { width: 0, addColorStop: () => undefined };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'fillText') return (text: string) => texts.push(text);
      if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
      return () => helper;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return {
    ...actual,
    ensureFloorPlanImageDecoded: () => Promise.resolve(),
    render2DTopDown: (options: Render2DOptions) => {
      const canvas = { width: 1200, height: 900, clientWidth: 1200, clientHeight: 900, getContext: () => ctx };
      actual.render2DTopDown({ ...options, canvas: canvas as unknown as HTMLCanvasElement });
    },
  };
});

const floor = makeFloor({
  id: 'g',
  items: [
    makeItem({ id: 'switch', type: 'light-switch', name: 'Light Switch', category: 'electronics', width: 0.12, depth: 0.05, height: 0.12, position: { x: 0, z: -3.97 } }),
    makeItem({ id: 'socket', type: 'power-outlet', name: 'Power Outlet', category: 'electronics', width: 0.12, depth: 0.05, height: 0.12, position: { x: 2, z: -3.97 } }),
  ],
});
const layout = makeLayout({ name: 'Wired', floors: [floor] });

describe('the blueprint keeps the electrical layer (#1112)', () => {
  beforeEach(() => {
    texts.length = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,STUB');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('draws the legend of the storey’s fittings on the printed plan', async () => {
    const rows = electricalPlan(floor).legend;
    expect(rows.length).toBeGreaterThan(0);
    const popup = {
      document: { write: () => undefined, close: () => undefined, readyState: 'loading' },
      addEventListener: () => undefined,
      close: () => undefined,
    };
    await writeBlueprint(popup as unknown as Window, layout, floor);
    for (const row of rows) expect(texts).toContain(legendLabel(row.kind));
  });
});
