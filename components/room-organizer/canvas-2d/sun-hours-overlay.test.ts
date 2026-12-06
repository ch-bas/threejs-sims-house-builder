import { describe, expect, it } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { drawSunHours, drawSunHoursLegend } from './sun-hours-overlay';
import type { RoomSunHours } from '../lib/sun-hours';

/** A 2D context that records the text it is asked to write and the fills it makes. */
function recorder(): { ctx: CanvasRenderingContext2D; texts: string[]; fills: string[] } {
  const texts: string[] = [];
  const fills: string[] = [];
  let fillStyle = '';
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (_target, key) => {
      if (key === 'fillText') return (text: string) => texts.push(text);
      if (key === 'fill') return () => fills.push(fillStyle);
      if (key === 'measureText') return (text: string) => ({ width: text.length * 5 });
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (key === 'fillStyle') return fillStyle;
      return () => {};
    },
    set: (_target, key, value) => {
      if (key === 'fillStyle') fillStyle = String(value);
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts, fills };
}

const room = (hours: number, x: number): RoomSunHours => ({
  room: {
    outline: [{ x, z: -4 }, { x: x + 4, z: -4 }, { x: x + 4, z: 4 }, { x, z: 4 }],
    area: 32,
    anchor: { x: x + 2, z: 0 },
  },
  hours,
  windows: 1,
});

describe('the sun-hours overlay on the plan (#1106)', () => {
  it('tints each room and labels its hours to the half hour', () => {
    const { ctx, texts, fills } = recorder();
    drawSunHours(ctx, makeLayout(), [room(0, -4), room(6.2, 0)], { scale: 40, offsetX: 0, offsetY: 0 });
    expect(fills).toHaveLength(2);
    expect(fills[0]).not.toBe(fills[1]);
    expect(texts).toEqual(['≈ 0 h', '≈ 6 h']);
  });

  it('says the figures are approximate, with the day', () => {
    const { ctx, texts } = recorder();
    drawSunHoursLegend(ctx, 172, { width: 800, height: 600 }, { left: 100, top: 100, right: 700, bottom: 500 }, []);
    expect(texts[0]).toBe('Sun hours, approximate · 21 Jun');
    expect(texts).toContain('10+ h');
  });
});
