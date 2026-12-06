// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = (file: string) => readFileSync(resolve(__dirname, file), 'utf8');

/** WCAG contrast of two opaque sRGB colours. */
function contrast(a: readonly number[], b: readonly number[]): number {
  const lum = (c: readonly number[]) => {
    const [r = 0, g = 0, bl = 0] = c.map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const over = (top: readonly number[], alpha: number, under: readonly number[]) =>
  under.map((v, i) => (top[i] ?? 0) * alpha + v * (1 - alpha));

describe('Red text on the dark drawer (#1151)', () => {
  it('uses the demolish ink, never the light-theme reds', () => {
    for (const file of readdirSync(__dirname).filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))) {
      expect(source(file), file).not.toMatch(/\btext-red-(?:[5-9]00)\b|\bbg-red-50\b/);
    }
    // #FFB3AD on the drawer (rgb 27 34 45), resting and under the hover wash.
    const drawer = [27, 34, 45];
    expect(contrast([255, 179, 173], drawer)).toBeGreaterThanOrEqual(4.5);
    expect(contrast([255, 179, 173], over([228, 82, 72], 0.15, drawer))).toBeGreaterThanOrEqual(4.5);
  });
});
